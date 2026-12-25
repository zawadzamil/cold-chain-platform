import { QueryFailedError } from 'typeorm';

export const PG_DEADLOCK = '40P01';
export const PG_LOCK_TIMEOUT = '55P03';
export const PG_UNIQUE_VIOLATION = '23505';

export function isPostgresError(error: unknown, code: string, constraint?: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: string; constraint?: string };
  return driverError.code === code && (!constraint || driverError.constraint === constraint);
}
