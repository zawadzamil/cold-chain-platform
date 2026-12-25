import { QueryFailedError } from 'typeorm';

export const PG_DEADLOCK = '40P01';
export const PG_LOCK_TIMEOUT = '55P03';
/** Text with a NUL character, in a text column and in a jsonb column. */
export const PG_BAD_CHARACTER = ['22021', '22P05'];
export const PG_UNIQUE_VIOLATION = '23505';

export function isPostgresError(error: unknown, code: string, constraint?: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: string; constraint?: string };
  return driverError.code === code && (!constraint || driverError.constraint === constraint);
}
