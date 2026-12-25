import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseEntity, TimestampColumn } from '../../../common/entities/base.entity';
import { RescueCaseStatus } from '../../../enums/rescue-case-status.enum';
import { Incident } from '../../incident/entities/incident.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { RescuePlan } from './rescue-plan.entity';

/** One shipment that needs moving off one failed truck. */
@Entity('rescue_cases')
export class RescueCase extends BaseEntity {
  @Column({ name: 'incident_id', type: 'uuid' })
  incidentId: string;

  @ManyToOne(() => Incident, (incident) => incident.cases)
  @JoinColumn({ name: 'incident_id' })
  incident: Incident;

  @Column({ name: 'shipment_id', type: 'uuid' })
  shipmentId: string;

  @ManyToOne(() => Shipment)
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  /** Only the pallets on the failed truck, which can be fewer than the shipment's total. */
  @Column({ name: 'pallets', type: 'int' })
  pallets: number;

  /** Null when the cargo is still being cooled, as in a traffic delay. */
  @TimestampColumn({ name: 'pickup_deadline_at', nullable: true })
  pickupDeadlineAt: number | null;

  @Column({ name: 'status', type: 'varchar' })
  status: RescueCaseStatus;

  /** Rises whenever the plans change, so a decision made on an old screen is refused. */
  @Column({ name: 'version', type: 'int', default: 0 })
  version: number;

  @TimestampColumn({ name: 'planned_at', nullable: true })
  plannedAt: number | null;

  @Column({ name: 'approved_by', type: 'varchar', nullable: true })
  approvedBy: string | null;

  @TimestampColumn({ name: 'approved_at', nullable: true })
  approvedAt: number | null;

  @OneToMany(() => RescuePlan, (plan) => plan.rescueCase)
  plans: RescuePlan[];
}
