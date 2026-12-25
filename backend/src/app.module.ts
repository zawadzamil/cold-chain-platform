import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseConfig } from './configs/database.config';
import { CustomGlobalExceptionFilter } from './exceptions/global.exception';
import { HealthController } from './modules/health/health.controller';
import { AuditModule } from './modules/audit/audit.module';
import { IncidentModule } from './modules/incident/incident.module';
import { ShipmentModule } from './modules/shipment/shipment.module';
import { SimulationModule } from './modules/simulation/simulation.module';
import { SeederModule } from './seeder/seeder.module';

@Module({
  imports: [TypeOrmModule.forRoot(databaseConfig), SeederModule, AuditModule, IncidentModule, ShipmentModule, SimulationModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: CustomGlobalExceptionFilter }],
})
export class AppModule {}
