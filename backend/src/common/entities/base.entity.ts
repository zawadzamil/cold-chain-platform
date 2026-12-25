import { BeforeInsert, BeforeUpdate, Column, ColumnOptions, PrimaryGeneratedColumn } from 'typeorm';

/** Postgres returns bigint as text. Epoch milliseconds fit safely in a JS number, so convert at the edge. */
export function TimestampColumn(options: ColumnOptions) {
  return Column({
    ...options,
    type: 'bigint',
    transformer: { to: (value?: number | null) => value, from: (value: string | null) => (value === null ? null : Number(value)) },
  });
}

export abstract class BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @TimestampColumn({ name: 'created_at' })
  createdAt: number;

  @TimestampColumn({ name: 'updated_at' })
  updatedAt: number;

  @BeforeInsert()
  beforeInsert() {
    this.createdAt = Date.now();
    this.updatedAt = this.createdAt;
  }

  @BeforeUpdate()
  beforeUpdate() {
    this.updatedAt = Date.now();
  }
}
