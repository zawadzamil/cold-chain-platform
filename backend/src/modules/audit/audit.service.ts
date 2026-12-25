import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { createPaginatedResponse } from '../../common/dto/pagination.dto';
import { AuditRepository } from './audit.repository';
import { AuditQueryDto } from './dto/audit-query.dto';
import { AuditLog } from './entities/audit-log.entity';

type AuditEntry = Pick<AuditLog, 'actor' | 'action' | 'outcome' | 'entityType' | 'entityId' | 'details'>;

@Injectable()
export class AuditService {
  constructor(private readonly auditRepository: AuditRepository) {}

  /** Pass the caller's manager so the entry commits or rolls back with the change it describes. */
  async record(entry: AuditEntry, manager: EntityManager = this.auditRepository.manager): Promise<void> {
    await manager.save(manager.create(AuditLog, entry));
  }

  async findAll(query: AuditQueryDto) {
    const [logs, total] = await this.auditRepository.findAndCount({
      where: { entityId: query.entityId },
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: query.page * query.size,
      take: query.size,
    });
    return createPaginatedResponse(logs, total, query);
  }
}
