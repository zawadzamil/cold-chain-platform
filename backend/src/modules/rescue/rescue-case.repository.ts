import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { AllocationStatus } from '../../enums/allocation-status.enum';
import { Allocation } from '../shipment/entities/allocation.entity';
import { Truck } from '../truck/entities/truck.entity';
import { RescueCase } from './entities/rescue-case.entity';
import { RescueTruck } from './rescue-planner';

@Injectable()
export class RescueCaseRepository extends Repository<RescueCase> {
  constructor(dataSource: DataSource) {
    super(RescueCase, dataSource.createEntityManager());
  }

  async findDetailed(where: { id?: string; incidentId?: string }, manager: EntityManager = this.manager): Promise<RescueCase[]> {
    return await manager.find(RescueCase, {
      where,
      relations: { incident: { truck: true }, shipment: { destinationHub: true }, plans: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async countPalletsOnTruck(manager: EntityManager, { shipmentId, incident }: RescueCase): Promise<number> {
    return (await manager.sum(Allocation, 'pallets', { shipmentId, truckId: incident.truckId, status: AllocationStatus.ACTIVE })) ?? 0;
  }

  /** Loads trucks in the form the planner needs. Without ids, loads the whole fleet. */
  async loadRescueTrucks(manager: EntityManager = this.manager, truckIds?: string[]): Promise<RescueTruck[]> {
    const trucks = await manager.find(Truck, { where: truckIds && { id: In(truckIds) }, relations: { zones: true } });
    const spoilage = await manager
      .createQueryBuilder(Allocation, 'allocation')
      .innerJoin('allocation.shipment', 'shipment')
      .select('allocation.truckId', 'truckId')
      .addSelect('MIN(shipment.spoilageAt)', 'earliest')
      .where('allocation.status = :active', { active: AllocationStatus.ACTIVE })
      .groupBy('allocation.truckId')
      .getRawMany<{ truckId: string; earliest: string }>();
    const earliestByTruck = new Map(spoilage.map(({ truckId, earliest }) => [truckId, Number(earliest)]));

    return trucks.map(({ id, code, status, destinationHubId, lat, lng, reliability, etaAt, zones }) => ({
      id,
      code,
      status,
      destinationHubId,
      lat,
      lng,
      reliability,
      etaAt,
      free: Object.fromEntries(zones.map(({ zone, capacity, booked }) => [zone, capacity - booked])),
      earliestSpoilageAt: earliestByTruck.get(id) ?? null,
    }));
  }
}
