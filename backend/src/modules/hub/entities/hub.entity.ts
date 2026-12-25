import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

@Entity('hubs')
export class Hub extends BaseEntity {
  @Column({ name: 'code', type: 'varchar' })
  code: string;

  @Column({ name: 'name', type: 'varchar' })
  name: string;

  @Column({ name: 'lat', type: 'double precision' })
  lat: number;

  @Column({ name: 'lng', type: 'double precision' })
  lng: number;
}
