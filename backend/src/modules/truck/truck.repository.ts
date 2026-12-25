import { Injectable } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { IncidentStatus } from '../../enums/incident-status.enum';
import { RescueCaseStatus } from '../../enums/rescue-case-status.enum';
import { TemperatureZone } from '../../enums/temperature-zone.enum';
import { TruckStatus } from '../../enums/truck-status.enum';
import { Truck } from './entities/truck.entity';

export interface FleetOverview {
  activeTrucks: number;
  failedTrucks: number;
  freeSlots: Record<TemperatureZone, number>;
  openIncidents: number;
  openCases: number;
}

@Injectable()
export class TruckRepository extends Repository<Truck> {
  constructor(dataSource: DataSource) {
    super(Truck, dataSource.createEntityManager());
  }

  async findFleet(): Promise<Truck[]> {
    return await this.find({ relations: { originHub: true, destinationHub: true, zones: true }, order: { code: 'ASC', zones: { zone: 'ASC' } } });
  }

  async getOverview(): Promise<FleetOverview> {
    const freeIn = (zone: TemperatureZone) => `
      (SELECT COALESCE(SUM(z.capacity - z.booked), 0)::int FROM truck_zones z JOIN trucks t ON t.id = z.truck_id
       WHERE t.status = '${TruckStatus.ACTIVE}' AND z.zone = '${zone}')`;
    const [overview] = await this.query(`
      SELECT
        (SELECT COUNT(*)::int FROM trucks WHERE status = '${TruckStatus.ACTIVE}') AS "activeTrucks",
        (SELECT COUNT(*)::int FROM trucks WHERE status <> '${TruckStatus.ACTIVE}') AS "failedTrucks",
        json_build_object('FROZEN', ${freeIn(TemperatureZone.FROZEN)}, 'CHILLED', ${freeIn(TemperatureZone.CHILLED)}) AS "freeSlots",
        (SELECT COUNT(*)::int FROM incidents WHERE status = '${IncidentStatus.OPEN}') AS "openIncidents",
        (SELECT COUNT(*)::int FROM rescue_cases WHERE status <> '${RescueCaseStatus.APPROVED}') AS "openCases"`);
    return overview;
  }
}
