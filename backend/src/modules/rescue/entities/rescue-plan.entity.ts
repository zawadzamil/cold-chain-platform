import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { RankedBy } from '../../../enums/ranked-by.enum';
import { RescuePlanStatus } from '../../../enums/rescue-plan-status.enum';
import { RescueCase } from './rescue-case.entity';

export interface RescueLeg {
  truckId: string;
  truckCode: string;
  pallets: number;
  distanceKm: number;
  pickupAt: number;
  deliverAt: number;
}

@Entity('rescue_plans')
export class RescuePlan extends BaseEntity {
  @Column({ name: 'case_id', type: 'uuid' })
  caseId: string;

  @ManyToOne(() => RescueCase, (rescueCase) => rescueCase.plans)
  @JoinColumn({ name: 'case_id' })
  rescueCase: RescueCase;

  @Column({ name: 'rank', type: 'int' })
  rank: number;

  @Column({ name: 'score', type: 'double precision' })
  score: number;

  @Column({ name: 'rationale', type: 'text' })
  rationale: string;

  @Column({ name: 'ranked_by', type: 'varchar' })
  rankedBy: RankedBy;

  @Column({ name: 'status', type: 'varchar' })
  status: RescuePlanStatus;

  @Column({ name: 'legs', type: 'jsonb' })
  legs: RescueLeg[];
}
