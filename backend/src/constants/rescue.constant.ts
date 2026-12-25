import { TemperatureZone } from '../enums/temperature-zone.enum';

const MINUTE_MS = 60_000;

export const MAX_RESCUE_DISTANCE_KM = 150;
export const DRIVE_SPEED_KMH = 50;
export const HANDOVER_MS = 20 * MINUTE_MS;
export const MAX_PLANS = 5;

/** How long cargo stays safe in a truck that has stopped cooling. */
export const HOLD_WITHOUT_COOLING_MS: Record<TemperatureZone, number> = {
  [TemperatureZone.CHILLED]: 120 * MINUTE_MS,
  [TemperatureZone.FROZEN]: 240 * MINUTE_MS,
};

/** Safe cargo temperatures in °C. */
export const ZONE_RANGE_C: Record<TemperatureZone, { min: number; max: number }> = {
  [TemperatureZone.FROZEN]: { min: -25, max: -15 },
  [TemperatureZone.CHILLED]: { min: 2, max: 8 },
};
