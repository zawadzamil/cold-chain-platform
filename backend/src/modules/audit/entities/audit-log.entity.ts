import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { AuditOutcome } from '../../../enums/audit-outcome.enum';

/** Append-only: a database trigger rejects updates and deletes. */
@Entity('audit_logs')
export class AuditLog extends BaseEntity {
  @Column({ name: 'actor', type: 'varchar' })
  actor: string;

  @Column({ name: 'action', type: 'varchar' })
  action: string;

  @Column({ name: 'outcome', type: 'varchar' })
  outcome: AuditOutcome;

  @Column({ name: 'entity_type', type: 'varchar' })
  entityType: string;

  @Column({ name: 'entity_id', type: 'varchar' })
  entityId: string;

  @Column({ name: 'details', type: 'jsonb', default: {} })
  details: object;
}
