import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { runTransaction } from '../common/utils/transaction.util';
import { AllocationSource } from '../enums/allocation-source.enum';
import { ShipmentStatus } from '../enums/shipment-status.enum';
import { TemperatureZone } from '../enums/temperature-zone.enum';
import { TruckStatus } from '../enums/truck-status.enum';
import { Hub } from '../modules/hub/entities/hub.entity';
import { Allocation } from '../modules/shipment/entities/allocation.entity';
import { Shipment } from '../modules/shipment/entities/shipment.entity';
import { TruckZone } from '../modules/truck/entities/truck-zone.entity';
import { Truck } from '../modules/truck/entities/truck.entity';
import { DEMO_HUBS, DEMO_SHIPMENTS, DEMO_TRUCKS } from './demo.data';

const HOUR_MS = 3_600_000;

@Injectable()
export class DemoSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoSeeder.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    await this.seedIfEmpty();
  }

  async seedIfEmpty(): Promise<void> {
    if ((await this.dataSource.manager.count(Hub)) > 0) return;
    await this.reset();
    this.logger.log('Demo data seeded');
  }

  /** Replaces everything with fresh demo data whose deadlines are relative to now. */
  async reset(): Promise<void> {
    await runTransaction(this.dataSource, async (manager) => {
      await manager.query(
        'TRUNCATE hubs, trucks, truck_zones, shipments, allocations, idempotency_records, incidents, alerts, rescue_cases, rescue_plans, audit_logs',
      );
      await this.seed(manager);
    });
  }

  private async seed(manager: EntityManager): Promise<void> {
    const now = Date.now();
    const hubs = await manager.save(DEMO_HUBS.map((hub) => manager.create(Hub, hub)));
    const hubId = new Map(hubs.map((hub) => [hub.code, hub.id]));

    const trucks = await manager.save(
      DEMO_TRUCKS.map(({ route, zones, ...truck }, index) =>
        manager.create(Truck, {
          ...truck,
          registrationNumber: `DHAKA-METRO-TA-${1101 + index}`,
          originHubId: hubId.get(route[0]),
          destinationHubId: hubId.get(route[1]),
          status: TruckStatus.ACTIVE,
          scheduledEtaAt: now + 4 * HOUR_MS,
          etaAt: now + 4 * HOUR_MS,
        }),
      ),
    );
    const truckByCode = new Map(trucks.map((truck) => [truck.code, truck]));

    await manager.save(
      DEMO_TRUCKS.flatMap((truck) =>
        Object.entries(truck.zones).map(([zone, capacity]) =>
          manager.create(TruckZone, {
            truckId: truckByCode.get(truck.code)!.id,
            zone: zone as TemperatureZone,
            capacity,
            booked: DEMO_SHIPMENTS.filter((shipment) => shipment.truckCode === truck.code && shipment.zone === zone).reduce(
              (sum, { pallets }) => sum + pallets,
              0,
            ),
          }),
        ),
      ),
    );

    for (const { truckCode, ...shipment } of DEMO_SHIPMENTS) {
      const truck = truckByCode.get(truckCode)!;
      const saved = await manager.save(
        manager.create(Shipment, {
          ...shipment,
          originHubId: truck.originHubId,
          destinationHubId: truck.destinationHubId,
          spoilageAt: now + 10 * HOUR_MS,
          status: ShipmentStatus.BOOKED,
        }),
      );
      await manager.save(
        manager.create(Allocation, { shipmentId: saved.id, truckId: truck.id, zone: saved.zone, pallets: saved.pallets, source: AllocationSource.BOOKING }),
      );
    }
  }
}
