import dayjs from 'dayjs';

const MINUTE_MS = 60_000;

export const formatDateTime = (time: number) => dayjs(time).format('D MMM, HH:mm');
export const formatTime = (time: number) => dayjs(time).format('HH:mm');
export const formatTimeWithSeconds = (time: number) => dayjs(time).format('D MMM, HH:mm:ss');

/** 95 minutes becomes "1 h 35 min". */
export function formatMinutes(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / MINUTE_MS));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** Recovery times range from milliseconds to hours. */
export function formatElapsed(ms: number): string {
  if (ms < 1_000) return `${ms} ms`;
  if (ms < MINUTE_MS) return `${(ms / 1_000).toFixed(1)} s`;
  return formatMinutes(ms);
}
