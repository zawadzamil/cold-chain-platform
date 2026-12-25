import { DataSource, EntityManager } from 'typeorm';
import { isPostgresError, PG_DEADLOCK } from './postgres-error.util';

/** Runs work in a transaction that gives up on a lock after 5 s and retries once if Postgres breaks a deadlock. */
export async function runTransaction<T>(dataSource: DataSource, work: (manager: EntityManager) => Promise<T>): Promise<T> {
  const attempt = () =>
    dataSource.transaction(async (manager) => {
      await manager.query(`SET LOCAL lock_timeout = '5s'`);
      return work(manager);
    });
  try {
    return await attempt();
  } catch (error) {
    if (!isPostgresError(error, PG_DEADLOCK)) throw error;
    return attempt();
  }
}
