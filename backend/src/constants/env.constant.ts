const env = process.env;

export const envConfig = {
  SERVER_PORT: Number(env.SERVER_PORT ?? 7080),
  DB_HOST: env.DB_HOST ?? '127.0.0.1',
  DB_PORT: Number(env.DB_PORT ?? 5432),
  DB_USERNAME: env.DB_USERNAME ?? 'postgres',
  DB_PASSWORD: env.DB_PASSWORD ?? 'postgres',
  DB_NAME: env.DB_NAME ?? 'coldchain',
  DB_POOL_MAX: Number(env.DB_POOL_MAX ?? 20),
  REDIS_HOST: env.REDIS_HOST ?? '127.0.0.1',
  REDIS_PORT: Number(env.REDIS_PORT ?? 6379),
  /** Base URL of an OpenAI-compatible model server. Empty turns AI ranking off. */
  AI_URL: env.AI_URL ?? '',
};
