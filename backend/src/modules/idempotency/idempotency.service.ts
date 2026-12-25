import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { EntityManager } from 'typeorm';
import { IdempotencyKeyReusedException } from '../../exceptions';
import { IdempotencyRecord } from './entities/idempotency-record.entity';

@Injectable()
export class IdempotencyService {
  /**
   * Runs work once per key, inside the caller's transaction. A concurrent duplicate waits on the unique key until the
   * first request commits, then replays its response. If the first rolls back, its claim goes too and the duplicate runs.
   */
  async execute<T>(manager: EntityManager, key: string, payload: object, work: () => Promise<T>): Promise<{ replayed: boolean; body: T }> {
    const requestHash = this.hash(payload);
    const claimed = await manager.query('INSERT INTO idempotency_records (key, request_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING key', [
      key,
      requestHash,
    ]);

    if (claimed.length === 0) {
      const record = await manager.findOneByOrFail(IdempotencyRecord, { key });
      if (record.requestHash !== requestHash) throw new IdempotencyKeyReusedException('This Idempotency-Key was already used for a different request');
      return { replayed: true, body: record.responseBody as T };
    }

    const body = await work();
    await manager.query('UPDATE idempotency_records SET response_body = $2 WHERE key = $1', [key, JSON.stringify(body)]);
    return { replayed: false, body };
  }

  /** Payloads are flat DTOs, so sorting the top-level keys is enough to ignore field order. */
  private hash(payload: object): string {
    const sorted = Object.entries(payload).sort(([a], [b]) => a.localeCompare(b));
    return createHash('sha256').update(JSON.stringify(sorted)).digest('hex');
  }
}
