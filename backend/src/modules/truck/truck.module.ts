import { Module } from '@nestjs/common';
import { TruckZoneRepository } from './truck-zone.repository';

@Module({ providers: [TruckZoneRepository], exports: [TruckZoneRepository] })
export class TruckModule {}
