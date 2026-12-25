import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { runTransaction } from '../../common/utils/transaction.util';
import { RankedBy } from '../../enums/ranked-by.enum';
import { RescueCaseStatus } from '../../enums/rescue-case-status.enum';
import { RescuePlanStatus } from '../../enums/rescue-plan-status.enum';
import { ResourceConflictException, ResourceNotFoundException } from '../../exceptions';
import { ChangePublisher } from '../socket/change-publisher.service';
import { RescueCaseResponse, serializeRescueCase } from './dto/rescue-case.serializer';
import { RescueCase } from './entities/rescue-case.entity';
import { RescuePlan } from './entities/rescue-plan.entity';
import { PlanRankerService } from './plan-ranker.service';
import { RescueCaseRepository } from './rescue-case.repository';
import { CargoAtRisk, planRescue } from './rescue-planner';

/** Expects the case with its incident's truck and its shipment's destination hub loaded. */
export function toCargoAtRisk({ incident, shipment, pallets, pickupDeadlineAt }: RescueCase): CargoAtRisk {
  return {
    sourceTruckId: incident.truckId,
    zone: shipment.zone,
    pallets,
    lat: incident.truck.lat,
    lng: incident.truck.lng,
    destinationHubId: shipment.destinationHubId,
    destLat: shipment.destinationHub.lat,
    destLng: shipment.destinationHub.lng,
    spoilageAt: shipment.spoilageAt,
    pickupDeadlineAt,
  };
}

@Injectable()
export class RescueCaseService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly rescueCaseRepository: RescueCaseRepository,
    private readonly planRankerService: PlanRankerService,
    private readonly changePublisher: ChangePublisher,
  ) {}

  async findByIncident(incidentId: string): Promise<RescueCaseResponse[]> {
    return await this.describe(await this.rescueCaseRepository.findDetailed({ incidentId }));
  }

  async findOne(id: string): Promise<RescueCaseResponse> {
    const [rescueCase] = await this.describe(await this.rescueCaseRepository.findDetailed({ id }));
    if (!rescueCase) throw new ResourceNotFoundException('Rescue case not found');
    return rescueCase;
  }

  async replanOnRequest(id: string): Promise<RescueCaseResponse> {
    await runTransaction(this.dataSource, async (manager) => {
      const locked = await manager.findOne(RescueCase, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked) throw new ResourceNotFoundException('Rescue case not found');
      if (locked.status === RescueCaseStatus.APPROVED) throw new ResourceConflictException(`This rescue was already approved by ${locked.approvedBy}`);
      await this.replan(manager, id);
    });
    await this.changePublisher.publish('incidents');
    void this.planRankerService.rank(id);
    return await this.findOne(id);
  }

  /** Recounts the cargo and replaces the proposed plans. The caller must hold the case's row lock, or have just created it. */
  async replan(manager: EntityManager, caseId: string): Promise<void> {
    const [rescueCase] = await this.rescueCaseRepository.findDetailed({ id: caseId }, manager);
    const now = Date.now();
    rescueCase.pallets = await this.rescueCaseRepository.countPalletsOnTruck(manager, rescueCase);
    const { plans } = planRescue(toCargoAtRisk(rescueCase), await this.rescueCaseRepository.loadRescueTrucks(manager), now);

    await manager.update(RescuePlan, { caseId, status: RescuePlanStatus.PROPOSED }, { status: RescuePlanStatus.SUPERSEDED });
    await manager.save(
      plans.map((plan, index) => manager.create(RescuePlan, { ...plan, caseId, rank: index + 1, rankedBy: RankedBy.RULES, status: RescuePlanStatus.PROPOSED })),
    );
    await manager.update(RescueCase, caseId, {
      status: plans.length > 0 ? RescueCaseStatus.OPEN : RescueCaseStatus.UNRESCUABLE,
      pallets: rescueCase.pallets,
      version: rescueCase.version + 1,
      // The first time only: together with the incident's openedAt this measures recovery time.
      plannedAt: rescueCase.plannedAt ?? (plans.length > 0 ? now : null),
    });
  }

  private async describe(cases: RescueCase[]): Promise<RescueCaseResponse[]> {
    const undecided = cases.some(({ status }) => status !== RescueCaseStatus.APPROVED);
    const trucks = undecided ? await this.rescueCaseRepository.loadRescueTrucks() : [];
    return cases.map((rescueCase) => {
      const rejected = rescueCase.status === RescueCaseStatus.APPROVED ? [] : planRescue(toCargoAtRisk(rescueCase), trucks, Date.now()).rejected;
      return serializeRescueCase(rescueCase, rejected);
    });
  }
}
