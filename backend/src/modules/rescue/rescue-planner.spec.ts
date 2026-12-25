import { TemperatureZone } from '../../enums/temperature-zone.enum';
import { TruckStatus } from '../../enums/truck-status.enum';
import { CargoAtRisk, checkTruck, recheckPlan, planRescue, RescueTruck } from './rescue-planner';

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const KM_IN_DEGREES = 1 / 111.195;

const cargo = (overrides: Partial<CargoAtRisk> = {}): CargoAtRisk => ({
  sourceTruckId: 'source',
  zone: TemperatureZone.CHILLED,
  pallets: 6,
  lat: 23,
  lng: 91,
  destinationHubId: 'ctg',
  destLat: 22,
  destLng: 91,
  spoilageAt: NOW + 10 * HOUR,
  pickupDeadlineAt: NOW + 2 * HOUR,
  ...overrides,
});

const truck = (code: string, km: number, overrides: Partial<RescueTruck> = {}): RescueTruck => ({
  id: code,
  code,
  status: TruckStatus.ACTIVE,
  destinationHubId: 'ctg',
  lat: 23 + km * KM_IN_DEGREES,
  lng: 91,
  reliability: 0.9,
  etaAt: NOW,
  free: { [TemperatureZone.CHILLED]: 8 },
  earliestSpoilageAt: null,
  ...overrides,
});

const codes = (plans: { legs: { truckCode: string }[] }[]) => plans.map(({ legs }) => legs.map(({ truckCode }) => truckCode));

describe('checkTruck', () => {
  it('accepts a safe truck and computes when it arrives', () => {
    const result = checkTruck(cargo(), truck('A', 50), NOW);
    expect(result).toMatchObject({ ok: true, distanceKm: 50 });
    if (!result.ok) return;
    const minutesFromNow = (time: number) => Math.round((time - NOW) / MINUTE);
    expect(minutesFromNow(result.pickupAt)).toBe(60);
    // 20 min handover, then 111.2 km at 50 km/h.
    expect(minutesFromNow(result.deliverAt)).toBe(60 + 20 + 133);
  });

  it('delivers no earlier than the truck itself is expected', () => {
    expect(checkTruck(cargo(), truck('A', 10, { etaAt: NOW + 9 * HOUR }), NOW)).toMatchObject({ ok: true, deliverAt: NOW + 9 * HOUR });
    expect(checkTruck(cargo(), truck('A', 10, { etaAt: NOW + 11 * HOUR }), NOW)).toEqual({ ok: false, reason: 'MISSES_DELIVERY' });
  });

  it.each([
    ['SAME_TRUCK', truck('source', 0), cargo()],
    ['NOT_ACTIVE', truck('A', 10, { status: TruckStatus.COOLING_FAILED }), cargo()],
    ['OTHER_DESTINATION', truck('A', 10, { destinationHubId: 'syl' }), cargo()],
    ['WRONG_ZONE', truck('A', 10, { free: { [TemperatureZone.FROZEN]: 8 } }), cargo()],
    ['NO_FREE_SLOTS', truck('A', 10, { free: { [TemperatureZone.CHILLED]: 0 } }), cargo()],
    ['TOO_FAR', truck('A', 151), cargo({ pickupDeadlineAt: null })],
    ['MISSES_PICKUP', truck('A', 110), cargo()],
    ['MISSES_DELIVERY', truck('A', 10), cargo({ spoilageAt: NOW + 2 * HOUR })],
    ['SPOILS_OWN_CARGO', truck('A', 10, { earliestSpoilageAt: NOW + 2 * HOUR }), cargo()],
  ])('rejects with %s', (reason, candidate, atRisk) => {
    expect(checkTruck(atRisk, candidate, NOW)).toEqual({ ok: false, reason });
  });

  it('gives delayed cargo no pickup deadline, because it is still being cooled', () => {
    expect(checkTruck(cargo({ pickupDeadlineAt: null }), truck('A', 110), NOW).ok).toBe(true);
  });
});

describe('planRescue', () => {
  it('ranks the closest truck first and explains each rejection', () => {
    const { plans, rejected } = planRescue(cargo(), [truck('FAR', 80), truck('NEAR', 10), truck('source', 0)], NOW);
    expect(codes(plans)[0]).toEqual(['NEAR']);
    expect(rejected).toEqual([{ truckCode: 'source', reason: 'SAME_TRUCK' }]);
    expect(plans[0].score).toBeGreaterThan(plans[1].score);
    expect(plans[0].rationale).toContain('NEAR');
  });

  it('prefers a single truck over a split when otherwise equal', () => {
    const { plans } = planRescue(cargo({ pallets: 8 }), [truck('A', 10), truck('B', 10)], NOW);
    expect(codes(plans)).toEqual([['A'], ['B']]);
  });

  it('offers a split when no truck fits alone, and moves every pallet', () => {
    const small = { free: { [TemperatureZone.CHILLED]: 4 } };
    const { plans } = planRescue(cargo(), [truck('A', 10, small), truck('B', 20, small)], NOW);
    expect(codes(plans)).toEqual([['A', 'B']]);
    expect(plans[0].legs.map(({ pallets }) => pallets)).toEqual([4, 2]);
  });

  it('returns no plans when total space is short', () => {
    expect(planRescue(cargo({ pallets: 9 }), [truck('A', 10)], NOW).plans).toEqual([]);
  });

  it('offers at most 5 plans', () => {
    const many = Array.from({ length: 9 }, (_, i) => truck(`T${i}`, 10 + i));
    expect(planRescue(cargo(), many, NOW).plans).toHaveLength(5);
  });

  it('gives the same order for the same trucks in any order', () => {
    const trucks = [truck('B', 10), truck('A', 10), truck('C', 30)];
    expect(planRescue(cargo(), [...trucks].reverse(), NOW)).toEqual(planRescue(cargo(), trucks, NOW));
  });
});

describe('recheckPlan', () => {
  const trucks = [truck('A', 10)];
  const [{ legs }] = planRescue(cargo(), trucks, NOW).plans;

  it('keeps a safe plan and refreshes its times', () => {
    const [leg] = recheckPlan(cargo(), legs, trucks, NOW + HOUR)!;
    expect(leg).toEqual({ ...legs[0], pickupAt: legs[0].pickupAt + HOUR, deliverAt: legs[0].deliverAt + HOUR });
  });

  it('fails once a truck lacks space, fails or disappears', () => {
    expect(recheckPlan(cargo(), legs, [truck('A', 10, { free: { [TemperatureZone.CHILLED]: 5 } })], NOW)).toBeNull();
    expect(recheckPlan(cargo(), legs, [truck('A', 10, { status: TruckStatus.BROKEN_DOWN })], NOW)).toBeNull();
    expect(recheckPlan(cargo(), legs, [], NOW)).toBeNull();
  });

  it('fails once too much time has passed', () => {
    expect(recheckPlan(cargo(), legs, trucks, NOW + 2 * HOUR)).toBeNull();
  });

  it('fails when the plan no longer covers the cargo', () => {
    expect(recheckPlan(cargo({ pallets: 7 }), legs, trucks, NOW)).toBeNull();
  });
});
