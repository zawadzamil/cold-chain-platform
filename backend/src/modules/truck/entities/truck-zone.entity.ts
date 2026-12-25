import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { TemperatureZone } from '../../../enums/temperature-zone.enum';
import { Truck } from './truck.entity';

@Entity('truck_zones')
export class TruckZone extends BaseEntity {
  @Column({ name: 'truck_id', type: 'uuid' })
  truckId: string;

  @ManyToOne(() => Truck, (truck) => truck.zones)
  @JoinColumn({ name: 'truck_id' })
  truck: Truck;

  @Column({ name: 'zone', type: 'varchar' })
  zone: TemperatureZone;

  @Column({ name: 'capacity', type: 'int' })
  capacity: number;

  @Column({ name: 'booked', type: 'int', default: 0 })
  booked: number;
}
