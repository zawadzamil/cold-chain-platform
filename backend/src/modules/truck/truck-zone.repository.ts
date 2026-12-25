import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { TemperatureZone } from '../../enums/temperature-zone.enum';
import { TruckZone } from './entities/truck-zone.entity';

@Injectable()
export class TruckZoneRepository extends Repository<TruckZone> {
  constructor(dataSource: DataSource) {
    super(TruckZone, dataSource.createEntityManager());
  }

  /**
   * Every change to a truck's space or status starts here, before touching shipments or rescue cases.
   * One fixed order means two transactions can wait for each other but never deadlock.
   */
  async lockZones(manager: EntityManager, { truckIds, zone }: { truckIds: string[]; zone?: TemperatureZone }): Promise<TruckZone[]> {
    return await manager.find(TruckZone, {
      where: { truckId: In(truckIds), zone },
      order: { truckId: 'ASC', zone: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
  }

  async addBooked(manager: EntityManager, truckId: string, zone: TemperatureZone, pallets: number): Promise<void> {
    await manager.increment(TruckZone, { truckId, zone }, 'booked', pallets);
  }
}
