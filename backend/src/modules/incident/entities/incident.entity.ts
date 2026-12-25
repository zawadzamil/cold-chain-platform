import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseEntity, TimestampColumn } from '../../../common/entities/base.entity';
import { IncidentStatus } from '../../../enums/incident-status.enum';
import { IncidentType } from '../../../enums/incident-type.enum';
import { RescueCase } from '../../rescue/entities/rescue-case.entity';
import { Truck } from '../../truck/entities/truck.entity';

@Entity('incidents')
export class Incident extends BaseEntity {
  @Column({ name: 'truck_id', type: 'uuid' })
  truckId: string;

  @ManyToOne(() => Truck)
  @JoinColumn({ name: 'truck_id' })
  truck: Truck;

  @Column({ name: 'type', type: 'varchar' })
  type: IncidentType;

  @Column({ name: 'status', type: 'varchar' })
  status: IncidentStatus;

  @Column({ name: 'alert_count', type: 'int', default: 0 })
  alertCount: number;

  @TimestampColumn({ name: 'opened_at' })
  openedAt: number;

  @OneToMany(() => RescueCase, (rescueCase) => rescueCase.incident)
  cases: RescueCase[];
}
