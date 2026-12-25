import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { runTransaction } from '../../common/utils/transaction.util';
import { envConfig } from '../../constants/env.constant';
import { RankedBy } from '../../enums/ranked-by.enum';
import { RescueCaseStatus } from '../../enums/rescue-case-status.enum';
import { RescuePlanStatus } from '../../enums/rescue-plan-status.enum';
import { ChangePublisher } from '../socket/change-publisher.service';
import { RescueCase } from './entities/rescue-case.entity';
import { RescuePlan } from './entities/rescue-plan.entity';
import { RescueCaseRepository } from './rescue-case.repository';

const TIMEOUT_MS = 60_000;
const MAX_REASON_LENGTH = 280;
const INSTRUCTIONS = [
  'You help a cold-chain dispatcher choose a rescue truck for cargo on a failed truck.',
  'Every plan below has already passed the capacity, temperature and time checks.',
  'Rank all plans from best to worst. Prefer more time before spoilage, then a shorter distance, then more reliable trucks, then fewer trucks.',
  'For each plan give one short sentence saying why it has that place. Use only the facts given.',
].join(' ');

interface RankedPlan {
  planId: string;
  reason: string;
}

/** Returns null unless the reply ranks exactly the given plans, each of them once. */
export function parseRanking(raw: string, planIds: string[]): RankedPlan[] | null {
  let ranking: unknown;
  try {
    ranking = (JSON.parse(raw) as { ranking?: unknown } | null)?.ranking;
  } catch {
    return null;
  }
  if (!Array.isArray(ranking) || ranking.length !== planIds.length) return null;

  const plans = ranking as Partial<RankedPlan>[];
  if (!planIds.every((id) => plans.some((plan) => plan?.planId === id))) return null;
  if (!plans.every(({ reason }) => typeof reason === 'string' && reason.trim())) return null;
  return plans.map(({ planId, reason }) => ({ planId: planId!, reason: reason!.trim().slice(0, MAX_REASON_LENGTH) }));
}

/**
 * Lets a local model reorder and explain plans that are already safe. It cannot add or change a plan, and
 * nothing waits for it: without a usable reply, the order from the rules stays.
 */
@Injectable()
export class PlanRankerService {
  private readonly logger = new Logger(PlanRankerService.name);
  /** shortcut: one request at a time, held in memory. Use a job queue when several API instances share a model. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly dataSource: DataSource,
    private readonly rescueCaseRepository: RescueCaseRepository,
    private readonly changePublisher: ChangePublisher,
  ) {}

  /** Call it after the plans are committed, and do not await it. It never throws. */
  rank(caseId: string): Promise<void> {
    if (!envConfig.AI_URL) return this.queue;
    this.queue = this.queue
      .then(() => this.rankNow(caseId))
      .catch((error: Error) => this.logger.warn(`AI ranking skipped, the rules ranking stays: ${error.message}`));
    return this.queue;
  }

  private async rankNow(caseId: string): Promise<void> {
    const [rescueCase] = await this.rescueCaseRepository.findDetailed({ id: caseId });
    if (rescueCase?.status !== RescueCaseStatus.OPEN) return;
    const plans = rescueCase.plans.filter(({ status }) => status === RescuePlanStatus.PROPOSED).sort((a, b) => a.rank - b.rank);
    if (plans.length < 2) return;

    // Short labels are easier for a small model to copy than UUIDs.
    const labels = plans.map((_, index) => `P${index + 1}`);
    const ranking = parseRanking(await this.askModel(await this.describe(rescueCase, plans), labels), labels);
    if (!ranking) throw new Error('the model did not rank exactly the given plans');

    const saved = await runTransaction(this.dataSource, async (manager) => {
      const locked = await manager.findOne(RescueCase, { where: { id: caseId }, lock: { mode: 'pessimistic_write' } });
      if (locked?.status !== RescueCaseStatus.OPEN || locked.version !== rescueCase.version) return false;
      for (const [index, { planId, reason }] of ranking.entries())
        await manager.update(RescuePlan, plans[labels.indexOf(planId)].id, { rank: index + 1, rationale: reason, rankedBy: RankedBy.AI });
      return true;
    });
    if (saved) await this.changePublisher.publish('incidents');
  }

  private async describe({ shipment, pallets }: RescueCase, plans: RescuePlan[]): Promise<string> {
    const trucks = await this.rescueCaseRepository.loadRescueTrucks(
      undefined,
      plans.flatMap(({ legs }) => legs.map(({ truckId }) => truckId)),
    );
    const reliability = new Map(trucks.map((truck) => [truck.id, truck.reliability]));
    const facts = plans.map(({ legs }, index) => {
      const trucksUsed = legs.map(({ truckId, truckCode, pallets: count, distanceKm, deliverAt }) => {
        const hoursToSpare = ((shipment.spoilageAt - deliverAt) / 3_600_000).toFixed(1);
        return `${truckCode} takes ${count} pallets, ${distanceKm} km away, ${hoursToSpare} hours to spare, reliability ${reliability.get(truckId)}`;
      });
      return `P${index + 1}: ${trucksUsed.join('; ')}`;
    });
    return [`Cargo: ${pallets} pallets of ${shipment.cargoType.toLowerCase()}, ${shipment.zone.toLowerCase()}.`, ...facts].join('\n');
  }

  private async askModel(facts: string, labels: string[]): Promise<string> {
    const schema = {
      type: 'object',
      properties: {
        ranking: {
          type: 'array',
          minItems: labels.length,
          maxItems: labels.length,
          items: {
            type: 'object',
            properties: { planId: { type: 'string', enum: labels }, reason: { type: 'string', maxLength: MAX_REASON_LENGTH } },
            required: ['planId', 'reason'],
            additionalProperties: false,
          },
        },
      },
      required: ['ranking'],
      additionalProperties: false,
    };
    const response = await fetch(`${envConfig.AI_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: INSTRUCTIONS },
          { role: 'user', content: facts },
        ],
        temperature: 0,
        response_format: { type: 'json_schema', json_schema: { name: 'ranking', strict: true, schema } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`the model server answered ${response.status}`);
    const { choices } = (await response.json()) as { choices: { message: { content: string } }[] };
    return choices[0].message.content;
  }
}
