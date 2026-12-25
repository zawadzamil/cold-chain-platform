import { createTestApp, expectLedgerBalanced, TestApp } from './support/test-app';

const HOUR_MS = 3_600_000;
let sequence = 0;

interface Leg {
  truckCode: string;
  pallets: number;
  deliverAt: number;
}
interface Plan {
  id: string;
  rank: number;
  legs: Leg[];
}
interface Case {
  id: string;
  version: number;
  status: string;
  pallets: number;
  approvedBy: string | null;
  shipment: { reference: string; status: string };
  plans: Plan[];
}

describe('Rescue approval', () => {
  let t: TestApp;

  const breakDown = async (truckCode = 'TRK-201'): Promise<string> => {
    const { body } = await t.http.post('/api/1.0.0/alerts').send({ eventId: `approval-${++sequence}`, truckCode, type: 'BREAKDOWN', recordedAt: Date.now() });
    return body.incidentId;
  };
  const incident = async (id: string) => (await t.http.get(`/api/1.0.0/incidents/${id}`)).body;
  const caseOf = async (incidentId: string, reference: string): Promise<Case> =>
    (await incident(incidentId)).cases.find(({ shipment }: Case) => shipment.reference === reference);
  const approve = (rescueCase: Case, plan: Plan, overrides: object = {}) =>
    t.http.post(`/api/1.0.0/rescue-cases/${rescueCase.id}/approve`).send({ planId: plan.id, version: rescueCase.version, actor: 'Nadia', ...overrides });
  const book = (body: object) =>
    t.http
      .post('/api/1.0.0/shipments')
      .set('Idempotency-Key', `approval-${++sequence}`)
      .send({
        reference: `APPROVAL-${sequence}`,
        customerName: 'Approval Test',
        cargoType: 'FOOD',
        zone: 'CHILLED',
        pallets: 1,
        originHubCode: 'DHK',
        destinationHubCode: 'CTG',
        spoilageAt: Date.now() + 10 * HOUR_MS,
        ...body,
      });
  const audits = async (entityId: string) => (await t.http.get(`/api/1.0.0/audit-logs?size=100&entityId=${entityId}`)).body.content;
  const palletsByTruck = async (reference: string) => {
    const rows = await t.dataSource.query(
      `SELECT t.code, SUM(a.pallets)::int AS pallets FROM allocations a JOIN shipments s ON s.id = a.shipment_id JOIN trucks t ON t.id = a.truck_id
       WHERE a.status = 'ACTIVE' AND s.reference = $1 GROUP BY t.code`,
      [reference],
    );
    return Object.fromEntries(rows.map(({ code, pallets }: { code: string; pallets: number }) => [code, pallets]));
  };

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterEach(() => expectLedgerBalanced(t.dataSource));
  afterAll(() => t?.close());

  it('20 managers approving competing plans at once dispatch one rescue', async () => {
    const pharma = await caseOf(await breakDown(), 'PHARMA-001');
    expect(pharma.plans).toHaveLength(2);
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) => approve(pharma, pharma.plans[i % 2], { actor: `Manager ${i}`, reason: 'Driver already nearby' })),
    );

    const winners = responses.filter(({ status }) => status === 200);
    const losers = responses.filter(({ status }) => status === 409);
    expect([winners.length, losers.length]).toEqual([1, 19]);
    expect(losers.every(({ body }) => body.message.includes(winners[0].body.approvedBy))).toBe(true);

    const legs: Leg[] = winners[0].body.plans[0].legs;
    expect(await palletsByTruck('PHARMA-001')).toEqual(Object.fromEntries(legs.map(({ truckCode, pallets }) => [truckCode, pallets])));

    const outcomes = (await audits(pharma.id)).map(({ outcome }: { outcome: string }) => outcome);
    expect(outcomes.filter((outcome: string) => outcome === 'ACCEPTED')).toHaveLength(1);
    expect(outcomes.filter((outcome: string) => outcome === 'REFUSED')).toHaveLength(19);
  });

  it('approving one shipment leaves the other open, and the incident resolves after both', async () => {
    const id = await breakDown();
    const pharma = await caseOf(id, 'PHARMA-001');
    const approved = await approve(pharma, pharma.plans[0]);
    expect(approved.body).toMatchObject({ status: 'APPROVED', approvedBy: 'Nadia', shipment: { status: 'RESCUED' }, plans: [{ status: 'APPROVED' }] });
    expect((await incident(id)).status).toBe('OPEN');

    const seafood = await caseOf(id, 'SEAFOOD-001');
    expect(seafood.status).toBe('OPEN');
    expect(seafood.plans.length).toBeGreaterThan(0);
    expect((await approve(seafood, seafood.plans[0])).status).toBe(200);
    expect((await incident(id)).status).toBe('RESOLVED');
  });

  it('shipment split over two failed trucks gets two cases, each moving only its own pallets', async () => {
    const reference = 'SPLIT-10';
    await book({ reference, zone: 'FROZEN', pallets: 10, destinationHubCode: 'SYL' });
    await t.dataSource.query(`UPDATE trucks SET destination_hub_id = (SELECT id FROM hubs WHERE code = 'SYL') WHERE code IN ('TRK-205', 'TRK-206')`);
    const [first, second] = [await breakDown('TRK-101'), await breakDown('TRK-102')];

    const six = await caseOf(first, reference);
    expect(six.pallets).toBe(6);
    const afterFirst = await approve(six, six.plans[0]);
    expect(afterFirst.body.shipment.status).toBe('AT_RISK');
    expect(await palletsByTruck(reference)).toEqual({ 'TRK-205': 6, 'TRK-102': 4 });

    const four = await caseOf(second, reference);
    expect(four.pallets).toBe(4);
    const viaTruck206 = four.plans.find(({ legs }) => legs[0].truckCode === 'TRK-206')!;
    const afterSecond = await approve(four, viaTruck206, { reason: 'TRK-205 is full' });
    expect(afterSecond.body.shipment.status).toBe('RESCUED');
    expect(await palletsByTruck(reference)).toEqual({ 'TRK-205': 6, 'TRK-206': 4 });
  });

  it('refuses when the rescue truck filled up after the proposal, moves nothing and plans again', async () => {
    const id = await breakDown();
    const pharma = await caseOf(id, 'PHARMA-001');
    expect(pharma.plans[0].legs[0].truckCode).toBe('TRK-202');
    await t.dataSource.query(`UPDATE trucks SET status = 'BROKEN_DOWN' WHERE code IN ('TRK-203', 'TRK-204', 'TRK-207')`);
    expect((await book({ pallets: 5 })).body.allocations).toMatchObject([{ truckCode: 'TRK-202' }]);
    await t.dataSource.query(`UPDATE trucks SET status = 'ACTIVE' WHERE code IN ('TRK-203', 'TRK-204')`);

    expect((await approve(pharma, pharma.plans[0])).status).toBe(409);
    expect(await palletsByTruck('PHARMA-001')).toEqual({ 'TRK-201': 6 });
    const replanned = await caseOf(id, 'PHARMA-001');
    expect(replanned.version).toBeGreaterThan(pharma.version);
    expect(replanned.plans.length).toBeGreaterThan(0);
    expect((await approve(replanned, replanned.plans[0])).status).toBe(200);
  });

  it('refuses when the rescue truck failed after the proposal, and drops it from the new plans', async () => {
    const id = await breakDown();
    const pharma = await caseOf(id, 'PHARMA-001');
    await breakDown('TRK-202');
    expect((await approve(pharma, pharma.plans[0])).status).toBe(409);
    const codes = (await caseOf(id, 'PHARMA-001')).plans.flatMap(({ legs }) => legs.map(({ truckCode }) => truckCode));
    expect(codes.sort()).toEqual(['TRK-203', 'TRK-204']);
  });

  it('two cases racing for the same last slots never oversell', async () => {
    await t.dataSource.query(`UPDATE trucks SET status = 'BROKEN_DOWN' WHERE code IN ('TRK-203', 'TRK-204')`);
    await t.dataSource.query(`UPDATE truck_zones SET capacity = 6 WHERE truck_id = (SELECT id FROM trucks WHERE code = 'TRK-202')`);
    expect((await book({ reference: 'FRUIT-2', pallets: 2 })).body.allocations).toMatchObject([{ truckCode: 'TRK-201' }]);
    const id = await breakDown();
    const [pharma, fruit] = [await caseOf(id, 'PHARMA-001'), await caseOf(id, 'FRUIT-2')];

    const responses = await Promise.all([approve(pharma, pharma.plans[0]), approve(fruit, fruit.plans[0])]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const statuses = [(await caseOf(id, 'PHARMA-001')).status, (await caseOf(id, 'FRUIT-2')).status];
    expect(statuses.sort()).toEqual(['APPROVED', 'UNRESCUABLE']);
    expect((await incident(id)).status).toBe('OPEN');
  });

  it('choosing a lower-ranked plan needs a reason and is audited as an override', async () => {
    const pharma = await caseOf(await breakDown(), 'PHARMA-001');
    expect((await approve(pharma, pharma.plans[1])).status).toBe(400);
    expect((await approve(pharma, pharma.plans[1], { reason: '   ' })).status).toBe(400);
    expect((await approve(pharma, pharma.plans[1], { reason: 'TRK-202 driver is over hours' })).status).toBe(200);
    expect(await audits(pharma.id)).toEqual([
      expect.objectContaining({
        actor: 'Nadia',
        action: 'RESCUE_OVERRIDDEN',
        outcome: 'ACCEPTED',
        details: expect.objectContaining({ reference: 'PHARMA-001', reason: 'TRK-202 driver is over hours', rank: 2 }),
      }),
    ]);
  });

  it('refuses an old version, a plan from another case and an unknown case', async () => {
    const id = await breakDown();
    const [pharma, seafood] = [await caseOf(id, 'PHARMA-001'), await caseOf(id, 'SEAFOOD-001')];
    await t.http.post(`/api/1.0.0/rescue-cases/${pharma.id}/replan`);
    expect((await approve(pharma, pharma.plans[0])).status).toBe(409);
    expect((await approve(pharma, seafood.plans[0])).status).toBe(404);
    expect((await approve({ ...pharma, id: pharma.plans[0].id }, pharma.plans[0])).status).toBe(404);
  });

  it('refuses a replaced plan even when it is sent with the new version', async () => {
    const id = await breakDown();
    const old = await caseOf(id, 'PHARMA-001');
    await t.http.post(`/api/1.0.0/rescue-cases/${old.id}/replan`);
    const response = await approve(await caseOf(id, 'PHARMA-001'), old.plans[0]);
    expect(response.status).toBe(409);
    expect(response.body.message).toContain('plans changed');
  });

  it('keeps a delayed rescue truck’s delay when the detour is added', async () => {
    await t.http
      .post('/api/1.0.0/alerts')
      .send({ eventId: `approval-${++sequence}`, truckCode: 'TRK-202', type: 'TRAFFIC_DELAY', delayMinutes: 60, recordedAt: Date.now() });
    const pharma = await caseOf(await breakDown(), 'PHARMA-001');
    const plan = pharma.plans.find(({ legs }) => legs[0].truckCode === 'TRK-202')!;
    expect((await approve(pharma, plan, { reason: 'Test' })).status).toBe(200);
    const [{ delay }] = await t.dataSource.query(`SELECT (eta_at - scheduled_eta_at)::float8 AS delay FROM trucks WHERE code = 'TRK-202'`);
    expect(delay).toBe(HOUR_MS);
  });

  it('extends the rescue truck ETA to cover the detour', async () => {
    await t.dataSource.query(`UPDATE trucks SET eta_at = 1, scheduled_eta_at = 1 WHERE code = 'TRK-202'`);
    const pharma = await caseOf(await breakDown(), 'PHARMA-001');
    const { body } = await approve(pharma, pharma.plans[0]);
    const [truck] = await t.dataSource.query(`SELECT eta_at::float8 AS eta, scheduled_eta_at::float8 AS scheduled FROM trucks WHERE code = 'TRK-202'`);
    expect(truck).toEqual({ eta: body.plans[0].legs[0].deliverAt, scheduled: body.plans[0].legs[0].deliverAt });
  });
});
