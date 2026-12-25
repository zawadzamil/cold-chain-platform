import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CacheService } from '../cache/cache.service';
import { Hub } from '../hub/entities/hub.entity';
import { Truck } from './entities/truck.entity';
import { TruckRepository } from './truck.repository';

@Injectable()
export class TruckService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly truckRepository: TruckRepository,
    private readonly cacheService: CacheService,
  ) {}

  async findFleet() {
    return await this.cacheService.getOrLoad('fleet', async () => (await this.truckRepository.findFleet()).map((truck) => this.serialize(truck)));
  }

  async getOverview() {
    return await this.cacheService.getOrLoad('overview', () => this.truckRepository.getOverview());
  }

  async findHubs() {
    return await this.dataSource.manager.find(Hub, { select: { code: true, name: true }, order: { code: 'ASC' } });
  }

  private serialize({ id, code, registrationNumber, originHub, destinationHub, status, etaAt, scheduledEtaAt, reliability, zones }: Truck) {
    return {
      id,
      code,
      registrationNumber,
      origin: { code: originHub.code, name: originHub.name },
      destination: { code: destinationHub.code, name: destinationHub.name },
      status,
      etaAt,
      scheduledEtaAt,
      reliability,
      zones: zones.map(({ zone, capacity, booked }) => ({ zone, capacity, booked })),
    };
  }
}
