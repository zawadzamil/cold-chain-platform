import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, Not } from 'typeorm';
import { runTransaction } from '../../common/utils/transaction.util';
import { AllocationSource } from '../../enums/allocation-source.enum';
import { AllocationStatus } from '../../enums/allocation-status.enum';
import { AuditOutcome } from '../../enums/audit-outcome.enum';
import { IncidentStatus } from '../../enums/incident-status.enum';
import { RescueCaseStatus } from '../../enums/rescue-case-status.enum';
import { RescuePlanStatus } from '../../enums/rescue-plan-status.enum';
import { ShipmentStatus } from '../../enums/shipment-status.enum';
import { InvalidRequestException, ResourceConflictException, ResourceNotFoundException } from '../../exceptions';
import { AuditService } from '../audit/audit.service';
import { Incident } from '../incident/entities/incident.entity';
import { Allocation } from '../shipment/entities/allocation.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { ChangePublisher } from '../socket/change-publisher.service';
import { TruckZoneRepository } from '../truck/truck-zone.repository';
import { Truck } from '../truck/entities/truck.entity';
import { ApproveRescueDto } from './dto/approve-rescue.dto';
import { RescueCaseResponse } from './dto/rescue-case.serializer';
import { RescueCase } from './entities/rescue-case.entity';
import { RescueLeg, RescuePlan } from './entities/rescue-plan.entity';
import { PlanRankerService } from './plan-ranker.service';
import { RescueCaseRepository } from './rescue-case.repository';
import { RescueCaseService, toCargoAtRisk } from './rescue-case.service';
import { recheckPlan } from './rescue-planner';

/** The plan was safe when proposed but no longer is, so the case needs new plans. */
class PlanOutdatedException extends ResourceConflictException {}

@Injectable()
export class RescueApprovalService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly rescueCaseRepository: RescueCaseRepository,
    private readonly rescueCaseService: RescueCaseService,
    private readonly truckZoneRepository: TruckZoneRepository,
    private readonly planRankerService: PlanRankerService,
    private readonly auditService: AuditService,
    private readonly changePublisher: ChangePublisher,
  ) {}

  /** The first valid approval moves the cargo. Everyone else is refused, and the refusal is audited too. */
  async approve(caseId: string, dto: ApproveRescueDto): Promise<RescueCaseResponse> {
    const plan = await this.findPlan(caseId, dto.planId);
    const isOverride = plan.rank > 1;
    if (isOverride && !dto.reason) throw new InvalidRequestException('Choosing a plan other than the recommended one needs a reason');
    const audit = {
      actor: dto.actor,
      action: isOverride ? 'RESCUE_OVERRIDDEN' : 'RESCUE_APPROVED',
      entityType: 'rescue_case',
      entityId: caseId,
      details: { reference: plan.rescueCase.shipment.reference, planId: plan.id, rank: plan.rank, legs: plan.legs, reason: dto.reason },
    };

    try {
      await runTransaction(this.dataSource, async (manager) => {
        await this.execute(manager, caseId, plan, dto);
        await this.auditService.record({ ...audit, outcome: AuditOutcome.ACCEPTED }, manager);
      });
    } catch (error) {
      if (!(error instanceof ResourceConflictException)) throw error;
      // Written after the rollback, otherwise the record of the refusal would be rolled back with it.
      await this.auditService.record({ ...audit, outcome: AuditOutcome.REFUSED, details: { ...audit.details, refusedBecause: error.message } });
      if (error instanceof PlanOutdatedException) await this.replanIfUnchanged(caseId, dto.version);
      throw error;
    }

    await this.changePublisher.publish('fleet', 'shipments', 'incidents');
    return await this.rescueCaseService.findOne(caseId);
  }

  private async findPlan(caseId: string, planId: string): Promise<RescuePlan> {
    const plan = await this.dataSource.manager.findOne(RescuePlan, {
      where: { id: planId, caseId },
      relations: { rescueCase: { incident: true, shipment: true } },
    });
    if (!plan) throw new ResourceNotFoundException('Rescue plan not found for this case');
    return plan;
  }

  private async execute(manager: EntityManager, caseId: string, plan: RescuePlan, { version, actor }: ApproveRescueDto): Promise<void> {
    // The trucks and shipment of a plan never change, so they are safe to read before locking. Lock order is fixed: zones, shipment, case.
    const rescueTruckIds = plan.legs.map(({ truckId }) => truckId);
    const { shipmentId, incident } = plan.rescueCase;
    await this.truckZoneRepository.lockZones(manager, { truckIds: [incident.truckId, ...rescueTruckIds] });
    await manager.findOne(Shipment, { where: { id: shipmentId }, lock: { mode: 'pessimistic_write' } });
    const locked = await manager.findOneOrFail(RescueCase, { where: { id: caseId }, lock: { mode: 'pessimistic_write' } });

    if (locked.status === RescueCaseStatus.APPROVED)
      throw new ResourceConflictException(`This rescue was already approved by ${locked.approvedBy}. Nothing was changed.`);
    const isCurrent = await manager.existsBy(RescuePlan, { id: plan.id, status: RescuePlanStatus.PROPOSED });
    if (locked.version !== version || !isCurrent) throw new ResourceConflictException('The plans changed while you were deciding. Review the new ones.');

    const [rescueCase] = await this.rescueCaseRepository.findDetailed({ id: caseId }, manager);
    const trucks = await this.rescueCaseRepository.loadRescueTrucks(manager, rescueTruckIds);
    const palletsNow = await this.rescueCaseRepository.countPalletsOnTruck(manager, rescueCase);
    const legs = palletsNow === rescueCase.pallets ? recheckPlan(toCargoAtRisk(rescueCase), plan.legs, trucks, Date.now()) : null;
    if (!legs)
      throw new PlanOutdatedException(
        'This plan is no longer safe: a rescue truck lost space, failed or is now too late. Nothing was moved. Review the updated case.',
      );

    await this.moveCargo(manager, rescueCase, legs);
    await this.close(manager, rescueCase, plan.id, legs, actor);
  }

  private async moveCargo(manager: EntityManager, { shipment, pallets, incident }: RescueCase, legs: RescueLeg[]): Promise<void> {
    await manager.update(
      Allocation,
      { shipmentId: shipment.id, truckId: incident.truckId, status: AllocationStatus.ACTIVE },
      { status: AllocationStatus.RELEASED },
    );
    await this.truckZoneRepository.addBooked(manager, incident.truckId, shipment.zone, -pallets);

    for (const leg of legs) {
      await manager.save(
        manager.create(Allocation, {
          shipmentId: shipment.id,
          truckId: leg.truckId,
          zone: shipment.zone,
          pallets: leg.pallets,
          source: AllocationSource.RESCUE,
        }),
      );
      await this.truckZoneRepository.addBooked(manager, leg.truckId, shipment.zone, leg.pallets);
      const truck = await manager.findOneByOrFail(Truck, { id: leg.truckId });
      // Both move by the detour, so a delay the truck already had stays visible. deliverAt is never before etaAt.
      truck.scheduledEtaAt += leg.deliverAt - truck.etaAt;
      truck.etaAt = leg.deliverAt;
      await manager.save(truck);
    }
  }

  private async close(manager: EntityManager, { id, incidentId, shipmentId }: RescueCase, planId: string, legs: RescueLeg[], actor: string): Promise<void> {
    await manager.update(RescuePlan, { caseId: id, status: RescuePlanStatus.PROPOSED }, { status: RescuePlanStatus.SUPERSEDED });
    await manager.update(RescuePlan, planId, { status: RescuePlanStatus.APPROVED, legs });
    await manager.update(RescueCase, id, { status: RescueCaseStatus.APPROVED, approvedBy: actor, approvedAt: Date.now() });

    // A shipment split over two failed trucks is only rescued once both parts are.
    const undecided = Not(RescueCaseStatus.APPROVED);
    if (!(await manager.existsBy(RescueCase, { shipmentId, status: undecided })))
      await manager.update(Shipment, shipmentId, { status: ShipmentStatus.RESCUED });
    if (!(await manager.existsBy(RescueCase, { incidentId, status: undecided })))
      await manager.update(Incident, incidentId, { status: IncidentStatus.RESOLVED });
  }

  /** Several managers can be refused for the same outdated plan. Only the first of them needs to trigger new plans. */
  private async replanIfUnchanged(caseId: string, version: number): Promise<void> {
    const replanned = await runTransaction(this.dataSource, async (manager) => {
      const locked = await manager.findOneOrFail(RescueCase, { where: { id: caseId }, lock: { mode: 'pessimistic_write' } });
      if (locked.version !== version || locked.status === RescueCaseStatus.APPROVED) return false;
      await this.rescueCaseService.replan(manager, caseId);
      return true;
    });
    if (!replanned) return;
    await this.changePublisher.publish('incidents');
    void this.planRankerService.rank(caseId);
  }
}
