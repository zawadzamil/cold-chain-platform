import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createClient } from 'redis';
import { envConfig } from '../../constants/env.constant';

export type RedisClient = ReturnType<typeof createClient>;
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

const TTL_SECONDS = 5;
const TIMEOUT_MS = 500;
// Test suites run in parallel on one Redis, each with its own database.
const VERSION_KEY = `${envConfig.DB_NAME}:version`;

/** Speeds up reads. It never decides anything: with Redis down, every read simply goes to Postgres. */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}

  /**
   * The key holds the version seen before the database read. A slow read that overlaps a change is therefore stored
   * under the old version, where nobody will look for it again.
   */
  async getOrLoad<T>(name: string, load: () => Promise<T>): Promise<T> {
    const key = await this.attempt(async () => `${envConfig.DB_NAME}:${name}:${(await this.redis.get(VERSION_KEY)) ?? 0}`);
    if (!key) return await load();

    const cached = await this.attempt(() => this.redis.get(key));
    if (cached) return JSON.parse(cached) as T;

    const value = await load();
    await this.attempt(() => this.redis.set(key, JSON.stringify(value), { EX: TTL_SECONDS }));
    return value;
  }

  /** Call after commit. If Redis fails here, old data can last at most as long as the TTL. */
  async invalidate(): Promise<void> {
    await this.attempt(() => this.redis.incr(VERSION_KEY));
  }

  onModuleDestroy() {
    this.redis.destroy();
  }

  private async attempt<T>(command: () => Promise<T>): Promise<T | null> {
    if (!this.redis.isReady) return null;
    let timer: NodeJS.Timeout | undefined;
    // The client's own timeout does not cover a command that was already sent to a frozen server.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer within ${TIMEOUT_MS} ms`)), TIMEOUT_MS);
    });
    try {
      return await Promise.race([command(), timeout]);
    } catch (error) {
      this.logger.warn(`Redis command failed, using Postgres: ${(error as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
