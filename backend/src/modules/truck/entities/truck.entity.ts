import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseEntity, TimestampColumn } from '../../../common/entities/base.entity';
import { TruckStatus } from '../../../enums/truck-status.enum';
import { Hub } from '../../hub/entities/hub.entity';
import { TruckZone } from './truck-zone.entity';

@Entity('trucks')
export class Truck extends BaseEntity {
  @Column({ name: 'code', type: 'varchar' })
  code: string;

  @Column({ name: 'registration_number', type: 'varchar' })
  registrationNumber: string;

  @Column({ name: 'origin_hub_id', type: 'uuid' })
  originHubId: string;

  @ManyToOne(() => Hub)
  @JoinColumn({ name: 'origin_hub_id' })
  originHub: Hub;

  @Column({ name: 'destination_hub_id', type: 'uuid' })
  destinationHubId: string;

  @ManyToOne(() => Hub)
  @JoinColumn({ name: 'destination_hub_id' })
  destinationHub: Hub;

  @Column({ name: 'status', type: 'varchar' })
  status: TruckStatus;

  @Column({ name: 'lat', type: 'double precision' })
  lat: number;

  @Column({ name: 'lng', type: 'double precision' })
  lng: number;

  /** Arrival on schedule. Delay alerts are measured from here, so repeating one never adds up. */
  @TimestampColumn({ name: 'scheduled_eta_at' })
  scheduledEtaAt: number;

  @TimestampColumn({ name: 'eta_at' })
  etaAt: number;

  /** Share of past trips completed without an incident, from 0 to 1. */
  @Column({ name: 'reliability', type: 'double precision' })
  reliability: number;

  @OneToMany(() => TruckZone, (zone) => zone.truck)
  zones: TruckZone[];
}
