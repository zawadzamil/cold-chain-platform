import { Logger, Module } from '@nestjs/common';
import { createClient } from 'redis';
import { envConfig } from '../../constants/env.constant';
import { CacheService, REDIS_CLIENT } from './cache.service';

/** Connects in the background, so the API starts and serves requests without waiting for Redis. */
function connectRedis() {
  const logger = new Logger('Redis');
  const client = createClient({
    socket: { host: envConfig.REDIS_HOST, port: envConfig.REDIS_PORT, connectTimeout: 2_000, reconnectStrategy: (retries) => Math.min(retries * 500, 10_000) },
    disableOfflineQueue: true,
  });
  client.on('error', (error: Error) => logger.warn(`Unavailable, reads go to Postgres: ${error.message}`));
  client.connect().catch(() => undefined); // Already reported by the error handler.
  return client;
}

@Module({ providers: [CacheService, { provide: REDIS_CLIENT, useFactory: connectRedis }], exports: [CacheService] })
export class CacheModule {}
