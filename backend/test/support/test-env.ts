process.env.DB_HOST = process.env.TEST_DB_HOST ?? '127.0.0.1';
process.env.DB_PORT = process.env.TEST_DB_PORT ?? '5544';
process.env.DB_USERNAME = 'postgres';
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD ?? 'postgres';
process.env.DB_NAME = `coldchain_test_${process.env.JEST_WORKER_ID ?? '1'}`;
process.env.REDIS_HOST = process.env.TEST_REDIS_HOST ?? '127.0.0.1';
process.env.REDIS_PORT = process.env.TEST_REDIS_PORT ?? '6399';
process.env.AI_URL = '';
