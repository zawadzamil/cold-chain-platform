import { Injectable } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { IncidentQueryDto } from './dto/incident-query.dto';
import { Incident } from './entities/incident.entity';

@Injectable()
export class IncidentRepository extends Repository<Incident> {
  constructor(dataSource: DataSource) {
    super(Incident, dataSource.createEntityManager());
  }

  async findPage({ page, size, status }: IncidentQueryDto): Promise<[Incident[], number]> {
    return await this.findAndCount({
      where: { status },
      relations: { truck: true, cases: true },
      order: { openedAt: 'DESC', id: 'ASC' },
      skip: page * size,
      take: size,
    });
  }
}
