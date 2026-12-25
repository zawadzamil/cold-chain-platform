import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configs/app.config';
import { CacheService } from '../../src/modules/cache/cache.service';
import { DemoSeeder } from '../../src/seeder/demo.seeder';

export interface TestApp {
  app: INestApplication;
  dataSource: DataSource;
  http: ReturnType<typeof request>;
  reset: () => Promise<void>;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return {
    app,
    dataSource: app.get(DataSource),
    http: request(app.getHttpServer()),
    reset: async () => {
      await app.get(DemoSeeder).reset();
      await app.get(CacheService).invalidate();
    },
    close: () => app.close(),
  };
}

/** The invariant behind every scenario: counters match allocations, and no shipment is partly booked. */
export async function expectLedgerBalanced(dataSource: DataSource) {
  const wrongCounters = await dataSource.query(`
    SELECT z.truck_id, z.zone, z.booked, COALESCE(SUM(a.pallets), 0)::int AS allocated
    FROM truck_zones z LEFT JOIN allocations a ON a.truck_id = z.truck_id AND a.zone = z.zone AND a.status = 'ACTIVE'
    GROUP BY z.id HAVING z.booked <> COALESCE(SUM(a.pallets), 0) OR z.booked > z.capacity`);
  const partialShipments = await dataSource.query(`
    SELECT s.reference, s.pallets, COALESCE(SUM(a.pallets), 0)::int AS allocated
    FROM shipments s LEFT JOIN allocations a ON a.shipment_id = s.id AND a.status = 'ACTIVE'
    GROUP BY s.id HAVING s.pallets <> COALESCE(SUM(a.pallets), 0)`);
  expect({ wrongCounters, partialShipments }).toEqual({ wrongCounters: [], partialShipments: [] });
}
