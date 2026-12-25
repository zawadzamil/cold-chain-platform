import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseEntity, TimestampColumn } from '../../../common/entities/base.entity';
import { CargoType } from '../../../enums/cargo-type.enum';
import { ShipmentStatus } from '../../../enums/shipment-status.enum';
import { TemperatureZone } from '../../../enums/temperature-zone.enum';
import { Hub } from '../../hub/entities/hub.entity';
import { Allocation } from './allocation.entity';

@Entity('shipments')
export class Shipment extends BaseEntity {
  @Column({ name: 'reference', type: 'varchar' })
  reference: string;

  @Column({ name: 'customer_name', type: 'varchar' })
  customerName: string;

  @Column({ name: 'cargo_type', type: 'varchar' })
  cargoType: CargoType;

  @Column({ name: 'zone', type: 'varchar' })
  zone: TemperatureZone;

  @Column({ name: 'pallets', type: 'int' })
  pallets: number;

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

  @TimestampColumn({ name: 'spoilage_at' })
  spoilageAt: number;

  @Column({ name: 'status', type: 'varchar' })
  status: ShipmentStatus;

  @OneToMany(() => Allocation, (allocation) => allocation.shipment)
  allocations: Allocation[];
}
