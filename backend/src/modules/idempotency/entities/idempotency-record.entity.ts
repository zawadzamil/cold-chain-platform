import { Column, Entity, PrimaryColumn } from 'typeorm';
import { TimestampColumn } from '../../../common/entities/base.entity';

@Entity('idempotency_records')
export class IdempotencyRecord {
  @PrimaryColumn({ name: 'key', type: 'varchar' })
  key: string;

  @Column({ name: 'request_hash', type: 'varchar' })
  requestHash: string;

  @Column({ name: 'response_body', type: 'jsonb', nullable: true })
  responseBody: unknown;

  @TimestampColumn({ name: 'created_at' })
  createdAt: number;
}
