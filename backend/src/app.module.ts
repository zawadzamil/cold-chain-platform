import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseConfig } from './configs/database.config';
import { CustomGlobalExceptionFilter } from './exceptions/global.exception';
import { HealthController } from './modules/health/health.controller';
import { SeederModule } from './seeder/seeder.module';

@Module({
  imports: [TypeOrmModule.forRoot(databaseConfig), SeederModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: CustomGlobalExceptionFilter }],
})
export class AppModule {}
