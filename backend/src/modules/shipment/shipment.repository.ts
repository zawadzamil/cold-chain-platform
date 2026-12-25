import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AllocationStatus } from '../../enums/allocation-status.enum';
import { ShipmentQueryDto } from './dto/shipment-query.dto';
import { Shipment } from './entities/shipment.entity';

@Injectable()
export class ShipmentRepository extends Repository<Shipment> {
  constructor(dataSource: DataSource) {
    super(Shipment, dataSource.createEntityManager());
  }

  async findDetailed(id: string, manager: EntityManager): Promise<Shipment> {
    return await this.detailedQuery(manager).where('shipment.id = :id', { id }).getOneOrFail();
  }

  async findPage({ page, size, status, searchKey }: ShipmentQueryDto): Promise<[Shipment[], number]> {
    const query = this.detailedQuery(this.manager);
    if (status) query.andWhere('shipment.status = :status', { status });
    if (searchKey?.trim()) {
      const escaped = searchKey.trim().replace(/[\\%_]/g, '\\$&');
      query.andWhere('(shipment.reference ILIKE :search OR shipment.customerName ILIKE :search)', { search: `%${escaped}%` });
    }
    return await query
      .orderBy('shipment.createdAt', 'DESC')
      .addOrderBy('shipment.id')
      .skip(page * size)
      .take(size)
      .getManyAndCount();
  }

  private detailedQuery(manager: EntityManager) {
    return manager
      .createQueryBuilder(Shipment, 'shipment')
      .innerJoinAndSelect('shipment.originHub', 'originHub')
      .innerJoinAndSelect('shipment.destinationHub', 'destinationHub')
      .leftJoinAndSelect('shipment.allocations', 'allocation', 'allocation.status = :active', { active: AllocationStatus.ACTIVE })
      .leftJoinAndSelect('allocation.truck', 'truck');
  }
}
