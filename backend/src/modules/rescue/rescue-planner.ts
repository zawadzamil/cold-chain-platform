import { DRIVE_SPEED_KMH, HANDOVER_MS, MAX_PLANS, MAX_RESCUE_DISTANCE_KM } from '../../constants/rescue.constant';
import { TemperatureZone } from '../../enums/temperature-zone.enum';
import { TruckStatus } from '../../enums/truck-status.enum';
import { RescueLeg } from './entities/rescue-plan.entity';

const HOUR_MS = 3_600_000;
const COMFORTABLE_SLACK_MS = 6 * HOUR_MS;

export interface CargoAtRisk {
  sourceTruckId: string;
  zone: TemperatureZone;
  pallets: number;
  lat: number;
  lng: number;
  destinationHubId: string;
  destLat: number;
  destLng: number;
  spoilageAt: number;
  pickupDeadlineAt: number | null;
}

export interface RescueTruck {
  id: string;
  code: string;
  status: TruckStatus;
  destinationHubId: string;
  lat: number;
  lng: number;
  reliability: number;
  etaAt: number;
  free: Partial<Record<TemperatureZone, number>>;
  /** When the first shipment already on board spoils. */
  earliestSpoilageAt: number | null;
}

export type RejectReason =
  'SAME_TRUCK' | 'NOT_ACTIVE' | 'OTHER_DESTINATION' | 'WRONG_ZONE' | 'NO_FREE_SLOTS' | 'TOO_FAR' | 'MISSES_PICKUP' | 'MISSES_DELIVERY' | 'SPOILS_OWN_CARGO';

export interface PlanDraft {
  legs: RescueLeg[];
  score: number;
  rationale: string;
}

type TruckCheck = { ok: true; distanceKm: number; pickupAt: number; deliverAt: number } | { ok: false; reason: RejectReason };

/** Decides whether one truck can take cargo without spoiling anything. No plan, AI-ranked or not, skips this. */
export function checkTruck(cargo: CargoAtRisk, truck: RescueTruck, now: number): TruckCheck {
  const reject = (reason: RejectReason): TruckCheck => ({ ok: false, reason });
  if (truck.id === cargo.sourceTruckId) return reject('SAME_TRUCK');
  if (truck.status !== TruckStatus.ACTIVE) return reject('NOT_ACTIVE');
  if (truck.destinationHubId !== cargo.destinationHubId) return reject('OTHER_DESTINATION');
  const free = truck.free[cargo.zone];
  if (free === undefined) return reject('WRONG_ZONE');
  if (free <= 0) return reject('NO_FREE_SLOTS');

  const distanceKm = haversineKm(truck, cargo);
  if (distanceKm > MAX_RESCUE_DISTANCE_KM) return reject('TOO_FAR');

  const pickupAt = Math.round(now + driveMs(distanceKm));
  if (cargo.pickupDeadlineAt !== null && pickupAt > cargo.pickupDeadlineAt) return reject('MISSES_PICKUP');

  const directAt = Math.round(pickupAt + HANDOVER_MS + driveMs(haversineKm(cargo, { lat: cargo.destLat, lng: cargo.destLng })));
  // A truck that is already running late does not catch up by taking on more cargo.
  const deliverAt = Math.max(directAt, truck.etaAt);
  if (deliverAt > cargo.spoilageAt) return reject('MISSES_DELIVERY');
  if (truck.earliestSpoilageAt !== null && deliverAt > truck.earliestSpoilageAt) return reject('SPOILS_OWN_CARGO');

  return { ok: true, distanceKm: Math.round(distanceKm * 10) / 10, pickupAt, deliverAt };
}

/** Builds every safe option: each truck that can take all the cargo, plus one split across trucks too small to take it alone. */
export function planRescue(cargo: CargoAtRisk, trucks: RescueTruck[], now: number) {
  const rejected: { truckCode: string; reason: RejectReason }[] = [];
  const safe: { truck: RescueTruck; free: number; leg: Omit<RescueLeg, 'pallets'> }[] = [];

  for (const truck of [...trucks].sort((a, b) => a.code.localeCompare(b.code))) {
    const check = checkTruck(cargo, truck, now);
    if (!check.ok) {
      rejected.push({ truckCode: truck.code, reason: check.reason });
      continue;
    }
    const { distanceKm, pickupAt, deliverAt } = check;
    safe.push({ truck, free: truck.free[cargo.zone]!, leg: { truckId: truck.id, truckCode: truck.code, distanceKm, pickupAt, deliverAt } });
  }

  const reliabilityOf = new Map(safe.map(({ truck }) => [truck.id, truck.reliability]));
  const options: RescueLeg[][] = safe.filter(({ free }) => free >= cargo.pallets).map(({ leg }) => [{ ...leg, pallets: cargo.pallets }]);

  const split: RescueLeg[] = [];
  let remaining = cargo.pallets;
  for (const { free, leg } of safe.filter((option) => option.free < cargo.pallets).sort((a, b) => b.free - a.free || a.leg.distanceKm - b.leg.distanceKm)) {
    if (remaining === 0) break;
    const pallets = Math.min(free, remaining);
    split.push({ ...leg, pallets });
    remaining -= pallets;
  }
  if (remaining === 0 && split.length > 1) options.push(split);

  const plans = options
    .map((legs) => describePlan(cargo, legs, Math.min(...legs.map(({ truckId }) => reliabilityOf.get(truckId)!))))
    .sort((a, b) => b.score - a.score || a.legs[0].truckCode.localeCompare(b.legs[0].truckCode))
    .slice(0, MAX_PLANS);
  return { plans, rejected };
}

/** Rechecks a proposed plan against current, locked data. Returns its legs with fresh times, or null if it is no longer safe. */
export function recheckPlan(cargo: CargoAtRisk, legs: RescueLeg[], trucks: RescueTruck[], now: number): RescueLeg[] | null {
  if (legs.reduce((sum, { pallets }) => sum + pallets, 0) !== cargo.pallets) return null;
  const rechecked: RescueLeg[] = [];
  for (const leg of legs) {
    const truck = trucks.find(({ id }) => id === leg.truckId);
    if (!truck || truck.free[cargo.zone]! < leg.pallets) return null;
    const check = checkTruck(cargo, truck, now);
    if (!check.ok) return null;
    rechecked.push({ ...leg, distanceKm: check.distanceKm, pickupAt: check.pickupAt, deliverAt: check.deliverAt });
  }
  return rechecked;
}

function describePlan(cargo: CargoAtRisk, legs: RescueLeg[], reliability: number): PlanDraft {
  const slackMs = cargo.spoilageAt - Math.max(...legs.map(({ deliverAt }) => deliverAt));
  const farthestKm = Math.max(...legs.map(({ distanceKm }) => distanceKm));
  const score =
    50 * Math.min(slackMs / COMFORTABLE_SLACK_MS, 1) + 30 * (1 - farthestKm / MAX_RESCUE_DISTANCE_KM) + 10 * reliability + (legs.length === 1 ? 10 : 0);

  const trucks = legs.map(({ truckCode, pallets }) => `${truckCode} (${pallets} pallets)`).join(' and ');
  return {
    legs,
    score: Math.round(score * 10) / 10,
    rationale: `${trucks}, up to ${Math.round(farthestKm)} km away. Delivers ${(slackMs / HOUR_MS).toFixed(1)} h before the cargo spoils.`,
  };
}

const driveMs = (km: number) => (km / DRIVE_SPEED_KMH) * HOUR_MS;

interface Point {
  lat: number;
  lng: number;
}

function haversineKm(from: Point, to: Point): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(to.lat - from.lat);
  const dLng = radians(to.lng - from.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}
