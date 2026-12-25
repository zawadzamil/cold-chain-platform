import { createTestApp, expectLedgerBalanced, TestApp } from './support/test-app';

describe('Simulator', () => {
  let t: TestApp;
  const run = (scenario: string, body: object = {}) => t.http.post(`/api/1.0.0/simulations/${scenario}`).send(body);

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterEach(() => expectLedgerBalanced(t.dataSource));
  afterAll(() => t?.close());

  it.each([
    ['surge', { requests: 200 }, { 201: 10, 409: 190 }],
    ['retry-storm', { copies: 100 }, { 201: 100 }],
    ['alert-storm', { alerts: 100 }, { 202: 100 }],
    ['dispatcher-conflict', { managers: 20 }, { 200: 1, 409: 19 }],
  ])('%s holds every guarantee', async (scenario, body, statusCounts) => {
    const response = await run(scenario, body);
    expect(response.status).toBe(200);
    expect(response.body.checks.length).toBeGreaterThan(1);
    expect(response.body.checks.filter(({ passed }: { passed: boolean }) => !passed)).toEqual([]);
    expect(response.body).toMatchObject({ sent: Object.values(body)[0], statusCounts });
    expect(response.body.p95Ms).toBeGreaterThanOrEqual(response.body.p50Ms);
  });

  it('starts from fresh data every time', async () => {
    await run('surge', { requests: 20 });
    expect((await run('surge', { requests: 20 })).body.statusCounts).toEqual({ 201: 10, 409: 10 });
  });

  it('second concurrent run returns 409', async () => {
    const responses = await Promise.all([run('surge', { requests: 50 }), run('retry-storm', { copies: 50 })]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it('reset restores the demo data', async () => {
    await run('surge', { requests: 20 });
    expect((await run('reset')).status).toBe(200);
    expect((await t.http.get('/api/1.0.0/shipments')).body.totalElements).toBe(2);
  });

  it('reset works while bookings are arriving', async () => {
    for (let round = 0; round < 3; round++) {
      const bookings = Array.from({ length: 80 }, (_, i) =>
        t.http
          .post('/api/1.0.0/shipments')
          .set('Idempotency-Key', `reset-${round}-${i}`)
          .send({
            reference: `RESET-${round}-${i}`,
            customerName: 'Reset Test',
            cargoType: 'SEAFOOD',
            zone: 'FROZEN',
            pallets: 1,
            originHubCode: 'DHK',
            destinationHubCode: 'SYL',
            spoilageAt: Date.now() + 36_000_000,
          })
          .then(({ status }) => status),
      );
      const [reset] = await Promise.all([run('reset'), ...bookings]);
      expect(reset.status).toBeLessThan(300);
    }
  });

  it('rejects sizes outside the limits', async () => {
    expect((await run('surge', { requests: 501 })).status).toBe(400);
    expect((await run('dispatcher-conflict', { managers: 1 })).status).toBe(400);
  });
});
