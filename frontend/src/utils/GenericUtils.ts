import { isAxiosError } from 'axios';

export function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string }>(error)) {
    if (!error.response || error.response.status === 502 || error.response.status === 504)
      return 'Cannot reach the server. Check that it is running, then try again.';
    return error.response.data?.message ?? `The server answered with an error (${error.response.status}).`;
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/** crypto.randomUUID needs HTTPS or localhost, and the console may be opened through a LAN address. */
export function createId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `${prefix}-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}
