import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { AlertType } from '../../../enums/alert-type.enum';

@Entity('alerts')
export class Alert extends BaseEntity {
  @Column({ name: 'event_id', type: 'varchar' })
  eventId: string;

  @Column({ name: 'truck_id', type: 'uuid' })
  truckId: string;

  @Column({ name: 'incident_id', type: 'uuid', nullable: true })
  incidentId: string | null;

  @Column({ name: 'type', type: 'varchar' })
  type: AlertType;

  @Column({ name: 'payload', type: 'jsonb' })
  payload: object;
}
