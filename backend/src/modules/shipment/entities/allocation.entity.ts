import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { AllocationSource } from '../../../enums/allocation-source.enum';
import { AllocationStatus } from '../../../enums/allocation-status.enum';
import { TemperatureZone } from '../../../enums/temperature-zone.enum';
import { Truck } from '../../truck/entities/truck.entity';
import { Shipment } from './shipment.entity';

@Entity('allocations')
export class Allocation extends BaseEntity {
  @Column({ name: 'shipment_id', type: 'uuid' })
  shipmentId: string;

  @ManyToOne(() => Shipment, (shipment) => shipment.allocations)
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  @Column({ name: 'truck_id', type: 'uuid' })
  truckId: string;

  @ManyToOne(() => Truck)
  @JoinColumn({ name: 'truck_id' })
  truck: Truck;

  @Column({ name: 'zone', type: 'varchar' })
  zone: TemperatureZone;

  @Column({ name: 'pallets', type: 'int' })
  pallets: number;

  @Column({ name: 'status', type: 'varchar', default: AllocationStatus.ACTIVE })
  status: AllocationStatus;

  @Column({ name: 'source', type: 'varchar' })
  source: AllocationSource;
}
