import { Logger } from '@nestjs/common';
import { CacheService, RedisClient } from './cache.service';

function fakeRedis(isReady = true) {
  const store = new Map<string, string>();
  return {
    isReady,
    get: async (key: string) => store.get(key) ?? null,
    set: async (key: string, value: string) => void store.set(key, value),
    incr: async (key: string) => {
      store.set(key, String(Number(store.get(key) ?? 0) + 1));
    },
  } as unknown as RedisClient;
}

describe('CacheService', () => {
  beforeAll(() => Logger.overrideLogger(false));

  it('serves the second read from the cache', async () => {
    const cache = new CacheService(fakeRedis());
    const load = jest.fn(async () => ({ free: 4 }));
    await cache.getOrLoad('fleet', load);
    expect(await cache.getOrLoad('fleet', load)).toEqual({ free: 4 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('a load that started before invalidate is not served after it', async () => {
    const cache = new CacheService(fakeRedis());
    let finishSlowRead: (value: string) => void = () => {};
    const slowRead = cache.getOrLoad('fleet', () => new Promise<string>((resolve) => (finishSlowRead = resolve)));
    await new Promise(setImmediate);
    await cache.invalidate();
    finishSlowRead('old');
    expect(await slowRead).toBe('old');
    expect(await cache.getOrLoad('fleet', async () => 'new')).toBe('new');
  });

  it('goes straight to the database when Redis is down or failing', async () => {
    const down = new CacheService(fakeRedis(false));
    expect(await down.getOrLoad('fleet', async () => 'db')).toBe('db');
    await expect(down.invalidate()).resolves.toBeUndefined();

    const reject = async () => {
      throw new Error('connection lost');
    };
    const failing = new CacheService({ isReady: true, get: reject, set: reject, incr: reject } as unknown as RedisClient);
    expect(await failing.getOrLoad('fleet', async () => 'db')).toBe('db');
    await expect(failing.invalidate()).resolves.toBeUndefined();
  });

  it('does not wait for a Redis that has frozen', async () => {
    const hang = () => new Promise(() => {});
    const frozen = new CacheService({ isReady: true, get: hang, set: hang, incr: hang } as unknown as RedisClient);
    expect(await frozen.getOrLoad('fleet', async () => 'db')).toBe('db');
    await expect(frozen.invalidate()).resolves.toBeUndefined();
  });

  it('does not hide a database error or run the query twice', async () => {
    const load = jest.fn(async () => {
      throw new Error('database down');
    });
    await expect(new CacheService(fakeRedis()).getOrLoad('fleet', load)).rejects.toThrow('database down');
    expect(load).toHaveBeenCalledTimes(1);
  });
});
