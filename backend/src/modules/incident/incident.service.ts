import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, Not } from 'typeorm';
import { createPaginatedResponse } from '../../common/dto/pagination.dto';
import { runTransaction } from '../../common/utils/transaction.util';
import { HOLD_WITHOUT_COOLING_MS, ZONE_RANGE_C } from '../../constants/rescue.constant';
import { AlertType } from '../../enums/alert-type.enum';
import { AllocationStatus } from '../../enums/allocation-status.enum';
import { AuditOutcome } from '../../enums/audit-outcome.enum';
import { IncidentStatus } from '../../enums/incident-status.enum';
import { IncidentType } from '../../enums/incident-type.enum';
import { RescueCaseStatus } from '../../enums/rescue-case-status.enum';
import { ShipmentStatus } from '../../enums/shipment-status.enum';
import { TruckStatus } from '../../enums/truck-status.enum';
import { InvalidRequestException, ResourceNotFoundException } from '../../exceptions';
import { AuditService } from '../audit/audit.service';
import { RescueCase } from '../rescue/entities/rescue-case.entity';
import { PlanRankerService } from '../rescue/plan-ranker.service';
import { RescueCaseService } from '../rescue/rescue-case.service';
import { Allocation } from '../shipment/entities/allocation.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { ChangePublisher } from '../socket/change-publisher.service';
import { TruckZoneRepository } from '../truck/truck-zone.repository';
import { TruckZone } from '../truck/entities/truck-zone.entity';
import { Truck } from '../truck/entities/truck.entity';
import { CreateAlertDto } from './dto/create-alert.dto';
import { IncidentQueryDto } from './dto/incident-query.dto';
import { Alert } from './entities/alert.entity';
import { Incident } from './entities/incident.entity';
import { IncidentRepository } from './incident.repository';

const MINUTE_MS = 60_000;
const SEVERITY = [IncidentType.TRAFFIC_DELAY, IncidentType.COOLING_FAILURE, IncidentType.BREAKDOWN];
const TRUCK_STATUS_AFTER = { [IncidentType.COOLING_FAILURE]: TruckStatus.COOLING_FAILED, [IncidentType.BREAKDOWN]: TruckStatus.BROKEN_DOWN };

const moreSevere = (a: IncidentType, b: IncidentType) => (SEVERITY.indexOf(a) >= SEVERITY.indexOf(b) ? a : b);

interface CargoOnTruck {
  shipment: Shipment;
  pallets: number;
}

interface Triage {
  incidentId: string | null;
  plannedCaseIds: string[];
}

@Injectable()
export class IncidentService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly incidentRepository: IncidentRepository,
    private readonly truckZoneRepository: TruckZoneRepository,
    private readonly rescueCaseService: RescueCaseService,
    private readonly planRankerService: PlanRankerService,
    private readonly auditService: AuditService,
    private readonly changePublisher: ChangePublisher,
  ) {}

  async findAll(query: IncidentQueryDto) {
    const [incidents, total] = await this.incidentRepository.findPage(query);
    const content = incidents.map((incident) => ({
      ...this.serialize(incident),
      totalCases: incident.cases.length,
      openCases: incident.cases.filter(({ status }) => status !== RescueCaseStatus.APPROVED).length,
    }));
    return createPaginatedResponse(content, total, query);
  }

  async findOne(id: string) {
    const incident = await this.incidentRepository.findOne({ where: { id }, relations: { truck: true } });
    if (!incident) throw new ResourceNotFoundException('Incident not found');
    return { ...this.serialize(incident), cases: await this.rescueCaseService.findByIncident(id) };
  }

  /** Records an alert once and, if it means trouble, has rescue plans ready by the time it returns. */
  async handleAlert(alert: CreateAlertDto): Promise<{ alertId: string; incidentId: string | null; duplicate: boolean }> {
    // A sender's clock can run ahead, and a time in the future would outrank every later alert.
    const dto = { ...alert, recordedAt: Math.min(alert.recordedAt, Date.now()) };
    const { plannedCaseIds, ...result } = await runTransaction(this.dataSource, async (manager) => {
      const truck = await manager.findOneBy(Truck, { code: dto.truckCode });
      if (!truck) throw new ResourceNotFoundException(`Unknown truck: ${dto.truckCode}`);

      const [created] = await manager.query(
        'INSERT INTO alerts (event_id, truck_id, type, payload) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id',
        [dto.eventId, truck.id, dto.type, JSON.stringify(dto)],
      );
      if (!created) {
        const original = await manager.findOneByOrFail(Alert, { eventId: dto.eventId });
        return { alertId: original.id, incidentId: original.incidentId, duplicate: true, plannedCaseIds: null };
      }

      const failure = await this.classify(manager, truck.id, dto);
      if (!failure) return { alertId: created.id as string, incidentId: null, duplicate: false, plannedCaseIds: null };

      const { incidentId, plannedCaseIds } = await this.triage(manager, truck.id, failure, dto);
      await manager.update(Alert, created.id, { incidentId });
      return { alertId: created.id as string, incidentId, duplicate: false, plannedCaseIds };
    });

    if (plannedCaseIds) {
      await this.changePublisher.publish('fleet', 'shipments', 'incidents');
      plannedCaseIds.forEach((caseId) => void this.planRankerService.rank(caseId));
    }
    return result;
  }

  /** Returns null for a reading that is within the safe range. */
  private async classify(manager: EntityManager, truckId: string, { type, zone, temperatureC }: CreateAlertDto): Promise<IncidentType | null> {
    if (type === AlertType.BREAKDOWN) return IncidentType.BREAKDOWN;
    if (type === AlertType.TRAFFIC_DELAY) return IncidentType.TRAFFIC_DELAY;
    if (!(await manager.existsBy(TruckZone, { truckId, zone }))) throw new InvalidRequestException(`This truck has no ${zone} zone`);
    const { min, max } = ZONE_RANGE_C[zone!];
    return temperatureC! < min || temperatureC! > max ? IncidentType.COOLING_FAILURE : null;
  }

  private async triage(manager: EntityManager, truckId: string, failure: IncidentType, { delayMinutes = 0, recordedAt }: CreateAlertDto): Promise<Triage> {
    // Bookings lock the same rows, so each one either commits first and is seen below, or waits and sees the failure.
    await this.truckZoneRepository.lockZones(manager, { truckIds: [truckId] });
    if (failure === IncidentType.TRAFFIC_DELAY && (await this.hasNewerDelay(manager, truckId, recordedAt))) return { incidentId: null, plannedCaseIds: [] };
    const truck = await manager.findOneByOrFail(Truck, { id: truckId });
    const wasCooling = truck.status === TruckStatus.ACTIVE;
    const cargo = await this.findCargo(manager, truckId);

    if (failure === IncidentType.TRAFFIC_DELAY) truck.etaAt = truck.scheduledEtaAt + delayMinutes * MINUTE_MS;
    else if (truck.status !== TruckStatus.BROKEN_DOWN) truck.status = TRUCK_STATUS_AFTER[failure];
    await manager.save(truck);

    const lostCooling = truck.status !== TruckStatus.ACTIVE;
    const atRisk = lostCooling ? cargo : cargo.filter(({ shipment }) => truck.etaAt > shipment.spoilageAt);

    const incident = await this.recordIncident(manager, truck, failure, atRisk.length > 0, lostCooling && !wasCooling);
    if (!incident || atRisk.length === 0) return { incidentId: incident?.id ?? null, plannedCaseIds: [] };

    return { incidentId: incident.id, plannedCaseIds: await this.openCases(manager, incident, atRisk, lostCooling && wasCooling, recordedAt) };
  }

  /** Retried alerts can arrive out of order, and only the latest delay is true. */
  private async hasNewerDelay(manager: EntityManager, truckId: string, recordedAt: number): Promise<boolean> {
    return await manager
      .createQueryBuilder(Alert, 'alert')
      .where('alert.truckId = :truckId AND alert.type = :type', { truckId, type: AlertType.TRAFFIC_DELAY })
      .andWhere(`(alert.payload->>'recordedAt')::bigint > :recordedAt`, { recordedAt })
      .getExists();
  }

  /** Joins the truck's open incident or starts one. A delay that endangers nothing needs no incident. */
  private async recordIncident(
    manager: EntityManager,
    truck: Truck,
    type: IncidentType,
    hasCargoAtRisk: boolean,
    alreadyFailed: boolean,
  ): Promise<Incident | null> {
    const open = await manager.findOneBy(Incident, { truckId: truck.id, status: IncidentStatus.OPEN });
    // Later alerts from a truck that has already failed and been emptied belong to that failure.
    const existing =
      open ?? (alreadyFailed && !hasCargoAtRisk ? await manager.findOne(Incident, { where: { truckId: truck.id }, order: { openedAt: 'DESC' } }) : null);
    if (existing) {
      existing.type = moreSevere(existing.type, type);
      existing.alertCount += 1;
      return await manager.save(existing);
    }
    if (type === IncidentType.TRAFFIC_DELAY && !hasCargoAtRisk) return null;

    const incident = await manager.save(
      manager.create(Incident, {
        truckId: truck.id,
        type,
        status: hasCargoAtRisk ? IncidentStatus.OPEN : IncidentStatus.RESOLVED,
        alertCount: 1,
        openedAt: Date.now(),
      }),
    );
    await this.auditService.record(
      {
        actor: 'system',
        action: 'INCIDENT_OPENED',
        outcome: AuditOutcome.ACCEPTED,
        entityType: 'incident',
        entityId: incident.id,
        details: { truckCode: truck.code, type },
      },
      manager,
    );
    return incident;
  }

  /** Adds a case per endangered shipment and plans it. Cases that this alert does not affect keep their plans. Returns the planned ones. */
  private async openCases(manager: EntityManager, incident: Incident, atRisk: CargoOnTruck[], coolingJustLost: boolean, recordedAt: number): Promise<string[]> {
    const shipmentIds = atRisk.map(({ shipment }) => shipment.id);
    await manager.find(Shipment, { where: { id: In(shipmentIds) }, order: { id: 'ASC' }, lock: { mode: 'pessimistic_write' } });
    await manager.update(Shipment, { id: In(shipmentIds) }, { status: ShipmentStatus.AT_RISK });

    const undecided = await manager.find(RescueCase, {
      where: { incidentId: incident.id, status: Not(RescueCaseStatus.APPROVED) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    const lostCooling = incident.type !== IncidentType.TRAFFIC_DELAY;
    // The cargo has been warming since the sender saw the failure, however late the alert arrives.

    const plannedCaseIds: string[] = [];
    for (const { shipment, pallets } of atRisk) {
      const existing = undecided.find(({ shipmentId }) => shipmentId === shipment.id);
      if (existing && !coolingJustLost && existing.pallets === pallets) continue;
      const pickupDeadlineAt = existing?.pickupDeadlineAt ?? (lostCooling ? recordedAt + HOLD_WITHOUT_COOLING_MS[shipment.zone] : null);
      const rescueCase = existing ?? manager.create(RescueCase, { incidentId: incident.id, shipmentId: shipment.id, pallets, status: RescueCaseStatus.OPEN });
      const { id } = await manager.save(Object.assign(rescueCase, { pickupDeadlineAt }));
      await this.rescueCaseService.replan(manager, id);
      plannedCaseIds.push(id);
    }
    return plannedCaseIds;
  }

  private async findCargo(manager: EntityManager, truckId: string): Promise<CargoOnTruck[]> {
    const allocations = await manager.find(Allocation, { where: { truckId, status: AllocationStatus.ACTIVE }, relations: { shipment: true } });
    const byShipment = new Map<string, CargoOnTruck>();
    for (const { shipment, pallets } of allocations) {
      const total = (byShipment.get(shipment.id)?.pallets ?? 0) + pallets;
      byShipment.set(shipment.id, { shipment, pallets: total });
    }
    return [...byShipment.values()];
  }

  private serialize({ id, type, status, alertCount, openedAt, truck }: Incident) {
    return { id, type, status, alertCount, openedAt, truck: { id: truck.id, code: truck.code, status: truck.status } };
  }
}
