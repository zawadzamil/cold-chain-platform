import { Module } from '@nestjs/common';
import { CacheModule } from '../cache/cache.module';
import { TruckZoneRepository } from './truck-zone.repository';
import { TruckController } from './truck.controller';
import { TruckRepository } from './truck.repository';
import { TruckService } from './truck.service';

@Module({
  imports: [CacheModule],
  controllers: [TruckController],
  providers: [TruckService, TruckRepository, TruckZoneRepository],
  exports: [TruckZoneRepository],
})
export class TruckModule {}
