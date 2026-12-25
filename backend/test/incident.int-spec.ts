import { createTestApp, expectLedgerBalanced, TestApp } from './support/test-app';

const MINUTE_MS = 60_000;
let sequence = 0;

describe('Alerts and triage', () => {
  let t: TestApp;
  const alert = (overrides: object = {}) =>
    t.http.post('/api/1.0.0/alerts').send({ eventId: `event-${++sequence}`, truckCode: 'TRK-201', type: 'BREAKDOWN', recordedAt: Date.now(), ...overrides });
  const incidents = async () => (await t.http.get('/api/1.0.0/incidents')).body;
  const detail = async (id: string) => (await t.http.get(`/api/1.0.0/incidents/${id}`)).body;
  const truck = async (code = 'TRK-201') =>
    (await t.dataSource.query('SELECT status, eta_at::float8 AS eta, scheduled_eta_at::float8 AS scheduled FROM trucks WHERE code = $1', [code]))[0];
  const references = (body: { cases: { shipment: { reference: string } }[] }) => body.cases.map(({ shipment }) => shipment.reference).sort();

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterEach(() => expectLedgerBalanced(t.dataSource));
  afterAll(() => t?.close());

  it('breakdown opens one incident with a planned case for each shipment', async () => {
    const response = await alert();
    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({ duplicate: false, incidentId: expect.any(String) });

    const incident = await detail(response.body.incidentId);
    expect(incident).toMatchObject({ type: 'BREAKDOWN', status: 'OPEN', alertCount: 1, truck: { code: 'TRK-201', status: 'BROKEN_DOWN' } });
    expect(references(incident)).toEqual(['PHARMA-001', 'SEAFOOD-001']);

    const pharma = incident.cases.find((item: { shipment: { reference: string } }) => item.shipment.reference === 'PHARMA-001');
    expect(pharma).toMatchObject({ status: 'OPEN', version: 1, pallets: 6, shipment: { status: 'AT_RISK' } });
    expect(Math.round((pharma.pickupDeadlineAt - incident.openedAt) / MINUTE_MS)).toBe(120);
    expect(pharma.plannedAt - incident.openedAt).toBeLessThan(MINUTE_MS);
    expect(pharma.plans.map(({ rank }: { rank: number }) => rank)).toEqual([1, 2]);
    expect(pharma.plans[0]).toMatchObject({ rankedBy: 'RULES', legs: [{ truckCode: 'TRK-202', pallets: 6 }] });
    expect(pharma.rejected).toEqual(
      expect.arrayContaining([
        { truckCode: 'TRK-205', reason: 'WRONG_ZONE' },
        { truckCode: 'TRK-207', reason: 'TOO_FAR' },
        { truckCode: 'TRK-301', reason: 'OTHER_DESTINATION' },
      ]),
    );
  });

  it('100 concurrent alerts with different ids open one incident', async () => {
    const responses = await Promise.all(Array.from({ length: 100 }, () => alert()));
    expect(responses.every(({ status }) => status === 202)).toBe(true);
    expect(await incidents()).toMatchObject({ totalElements: 1, content: [{ alertCount: 100, openCases: 2, totalCases: 2 }] });
    const incident = await detail(responses[0].body.incidentId);
    expect(incident.cases.map(({ version }: { version: number }) => version)).toEqual([1, 1]);
  });

  it('20 concurrent copies of one alert count once', async () => {
    const responses = await Promise.all(Array.from({ length: 20 }, () => alert({ eventId: 'same-event' })));
    expect(responses.filter(({ body }) => body.duplicate)).toHaveLength(19);
    expect(new Set(responses.map(({ body }) => body.incidentId)).size).toBe(1);
    expect((await incidents()).content[0].alertCount).toBe(1);
  });

  it('in-range temperature changes nothing, out-of-range fails the truck', async () => {
    expect((await alert({ type: 'TEMPERATURE', zone: 'CHILLED', temperatureC: 8 })).body.incidentId).toBeNull();
    expect((await truck()).status).toBe('ACTIVE');
    const { body } = await alert({ type: 'TEMPERATURE', zone: 'CHILLED', temperatureC: 8.1 });
    expect((await truck()).status).toBe('COOLING_FAILED');
    expect((await detail(body.incidentId)).type).toBe('COOLING_FAILURE');
  });

  it('short delay moves the ETA without an incident, and repeating it does not add up', async () => {
    await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 30 });
    await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 30 });
    const { eta, scheduled, status } = await truck();
    expect(eta - scheduled).toBe(30 * MINUTE_MS);
    expect(status).toBe('ACTIVE');
    expect((await incidents()).totalElements).toBe(0);
  });

  it('an older delay that arrives late does not overwrite a newer one', async () => {
    await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 60 });
    expect((await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 30, recordedAt: Date.now() - 60 * MINUTE_MS })).status).toBe(202);
    const { eta, scheduled } = await truck();
    expect(eta - scheduled).toBe(60 * MINUTE_MS);
  });

  it.each([Date.now() + 24 * 60 * MINUTE_MS, 1e300])('a sender clock that runs ahead (%d) does not block later delays', async (recordedAt) => {
    expect((await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 60, recordedAt })).status).toBe(202);
    expect((await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 30 })).status).toBe(202);
    const { eta, scheduled } = await truck();
    expect(eta - scheduled).toBe(30 * MINUTE_MS);
  });

  it('never proposes a rescue truck that is itself too late', async () => {
    await alert({ truckCode: 'TRK-202', type: 'TRAFFIC_DELAY', delayMinutes: 600 });
    const { cases } = await detail((await alert()).body.incidentId);
    const pharma = cases.find((item: { shipment: { reference: string } }) => item.shipment.reference === 'PHARMA-001');
    expect(pharma.rejected).toContainEqual({ truckCode: 'TRK-202', reason: 'MISSES_DELIVERY' });
    expect(pharma.plans.map(({ legs }: { legs: { truckCode: string }[] }) => legs.map(({ truckCode }) => truckCode))).toEqual([['TRK-203', 'TRK-204']]);
  });

  it('counts the pickup deadline from when the sender saw the failure', async () => {
    const recordedAt = Date.now() - 100 * MINUTE_MS;
    const { cases } = await detail((await alert({ recordedAt })).body.incidentId);
    const pharma = cases.find((item: { shipment: { reference: string } }) => item.shipment.reference === 'PHARMA-001');
    expect(pharma.pickupDeadlineAt).toBe(recordedAt + 120 * MINUTE_MS);
  });

  it('rejects a time in seconds instead of milliseconds', async () => {
    expect((await alert({ recordedAt: Math.floor(Date.now() / 1000) })).status).toBe(400);
  });

  it('long delay opens cases with no pickup deadline', async () => {
    const { body } = await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 400 });
    const incident = await detail(body.incidentId);
    expect(references(incident)).toEqual(['PHARMA-001', 'SEAFOOD-001']);
    expect(incident.cases[0].pickupDeadlineAt).toBeNull();
  });

  it('breakdown during a delay raises severity, adds missing cases and sets deadlines', async () => {
    await t.dataSource.query(`UPDATE shipments SET spoilage_at = spoilage_at - 14400000 WHERE reference = 'PHARMA-001'`);
    const first = await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 180 });
    expect(references(await detail(first.body.incidentId))).toEqual(['PHARMA-001']);

    const second = await alert({ type: 'BREAKDOWN' });
    expect(second.body.incidentId).toBe(first.body.incidentId);
    const incident = await detail(first.body.incidentId);
    expect(incident).toMatchObject({ type: 'BREAKDOWN', alertCount: 2 });
    expect(references(incident)).toEqual(['PHARMA-001', 'SEAFOOD-001']);
    expect(incident.cases.every((item: { pickupDeadlineAt: number | null }) => item.pickupDeadlineAt !== null)).toBe(true);

    await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 200 });
    expect((await detail(first.body.incidentId)).type).toBe('BREAKDOWN');
    expect((await truck()).status).toBe('BROKEN_DOWN');
  });

  it('recounts the case when more of the same shipment has since been moved onto the truck', async () => {
    const { body } = await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 400 });
    await t.dataSource.query(`
      WITH added AS (
        INSERT INTO allocations (shipment_id, truck_id, zone, pallets, source)
        SELECT shipment_id, truck_id, zone, 2, 'RESCUE' FROM allocations WHERE zone = 'CHILLED' RETURNING shipment_id, truck_id, zone
      ), counted AS (
        UPDATE truck_zones z SET booked = booked + 2 FROM added a WHERE z.truck_id = a.truck_id AND z.zone = a.zone
      )
      UPDATE shipments s SET pallets = pallets + 2 FROM added a WHERE s.id = a.shipment_id`);
    await alert({ type: 'TRAFFIC_DELAY', delayMinutes: 410 });
    const pharma = (await detail(body.incidentId)).cases.find((item: { shipment: { zone: string } }) => item.shipment.zone === 'CHILLED');
    expect(pharma).toMatchObject({ pallets: 8, version: 2, plans: [{ legs: [{ pallets: 8 }] }, { legs: [{ pallets: 4 }, { pallets: 4 }] }] });
  });

  it('breakdown racing 30 bookings leaves no cargo on the failed truck without a case', async () => {
    const book = () =>
      t.http
        .post('/api/1.0.0/shipments')
        .set('Idempotency-Key', `race-${++sequence}`)
        .send({
          reference: `RACE-${sequence}`,
          customerName: 'Race',
          cargoType: 'SEAFOOD',
          zone: 'FROZEN',
          pallets: 1,
          originHubCode: 'DHK',
          destinationHubCode: 'CTG',
          spoilageAt: Date.now() + 600 * MINUTE_MS,
        });
    await Promise.all([...Array.from({ length: 15 }, book), alert(), ...Array.from({ length: 15 }, book)]);
    const forgotten = await t.dataSource.query(`
      SELECT s.reference FROM allocations a JOIN shipments s ON s.id = a.shipment_id JOIN trucks t ON t.id = a.truck_id
      WHERE a.status = 'ACTIVE' AND t.code = 'TRK-201' AND NOT EXISTS (SELECT 1 FROM rescue_cases c WHERE c.shipment_id = s.id AND c.pallets = a.pallets)`);
    expect(forgotten).toEqual([]);
  });

  it('empty truck failing is recorded once and resolved, and later alerts join it', async () => {
    const first = await alert({ truckCode: 'TRK-301' });
    const second = await alert({ truckCode: 'TRK-301' });
    expect(second.body.incidentId).toBe(first.body.incidentId);
    expect(await incidents()).toMatchObject({ totalElements: 1, content: [{ status: 'RESOLVED', alertCount: 2 }] });
  });

  it('marks cargo unrescuable when no truck is safe, and plans again on request', async () => {
    await t.dataSource.query(`UPDATE trucks SET status = 'BROKEN_DOWN' WHERE code IN ('TRK-202', 'TRK-203', 'TRK-204')`);
    const { body } = await alert();
    const pharma = async () =>
      (await detail(body.incidentId)).cases.find((item: { shipment: { reference: string } }) => item.shipment.reference === 'PHARMA-001');
    expect(await pharma()).toMatchObject({ status: 'UNRESCUABLE', plans: [], plannedAt: null });

    await t.dataSource.query(`UPDATE trucks SET status = 'ACTIVE' WHERE code = 'TRK-202'`);
    const replanned = await t.http.post(`/api/1.0.0/rescue-cases/${(await pharma()).id}/replan`);
    expect(replanned.status).toBe(200);
    expect(replanned.body).toMatchObject({ status: 'OPEN', version: 2, plans: [{ legs: [{ truckCode: 'TRK-202' }] }] });
  });

  it('rejects bad input with a clear status', async () => {
    expect((await alert({ truckCode: 'TRK-999' })).status).toBe(404);
    expect((await alert({ type: 'TEMPERATURE', zone: 'CHILLED' })).status).toBe(400);
    expect((await alert({ type: 'TRAFFIC_DELAY' })).status).toBe(400);
    expect((await alert({ truckCode: 'TRK-202', type: 'TEMPERATURE', zone: 'FROZEN', temperatureC: 0 })).status).toBe(400);
    expect((await t.http.get('/api/1.0.0/incidents/not-a-uuid')).status).toBe(400);
    expect((await t.http.get('/api/1.0.0/incidents/6f1f64a2-9d0e-4c8b-8f0b-0d6f1f5b2a10')).status).toBe(404);
  });
});
