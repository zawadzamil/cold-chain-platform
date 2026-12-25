import { createTestApp, expectLedgerBalanced, TestApp } from './support/test-app';

const HOUR_MS = 3_600_000;
const URL = '/api/1.0.0/shipments';
let sequence = 0;

const booking = (overrides: object = {}) => ({
  reference: `REF-${++sequence}`,
  customerName: 'Test Exporter',
  cargoType: 'SEAFOOD',
  zone: 'FROZEN',
  pallets: 1,
  originHubCode: 'DHK',
  destinationHubCode: 'SYL',
  spoilageAt: Date.now() + 10 * HOUR_MS,
  ...overrides,
});

describe('Booking', () => {
  let t: TestApp;
  const book = (body: object, key = `key-${++sequence}`) => t.http.post(URL).set('Idempotency-Key', key).send(body);
  const count = async (sql: string) => Number((await t.dataSource.query(sql))[0].count);
  const statuses = (responses: { status: number }[]) => {
    const counts: Record<number, number> = {};
    for (const { status } of responses) counts[status] = (counts[status] ?? 0) + 1;
    return counts;
  };

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterEach(() => expectLedgerBalanced(t.dataSource));
  afterAll(() => t?.close());

  it('200 concurrent 1-pallet bookings for 10 slots sell exactly 10', async () => {
    const responses = await Promise.all(Array.from({ length: 200 }, () => book(booking())));
    expect(statuses(responses)).toEqual({ 201: 10, 409: 190 });
  });

  it('10 pallets split 6 and 4 across two trucks', async () => {
    const response = await book(booking({ pallets: 10 }));
    expect(response.status).toBe(201);
    expect(response.body.allocations).toEqual([
      expect.objectContaining({ truckCode: 'TRK-101', pallets: 6 }),
      expect.objectContaining({ truckCode: 'TRK-102', pallets: 4 }),
    ]);
  });

  it('two concurrent 6-pallet bookings for 10 slots book one shipment whole', async () => {
    const responses = await Promise.all([book(booking({ pallets: 6 })), book(booking({ pallets: 6 }))]);
    expect(statuses(responses)).toEqual({ 201: 1, 409: 1 });
    expect(await count(`SELECT SUM(pallets) AS count FROM allocations a JOIN trucks t ON t.id = a.truck_id WHERE t.code LIKE 'TRK-1%'`)).toBe(6);
  });

  it('50 concurrent requests with one key create one shipment', async () => {
    const body = booking({ pallets: 2 });
    const responses = await Promise.all(Array.from({ length: 50 }, () => book(body, 'same-key')));
    expect(statuses(responses)).toEqual({ 201: 50 });
    expect(new Set(responses.map((response) => response.body.id)).size).toBe(1);
    expect(responses.filter((response) => response.headers['idempotency-replayed'] === 'true')).toHaveLength(49);
    expect(await count(`SELECT COUNT(*) FROM shipments WHERE reference = '${body.reference}'`)).toBe(1);
  });

  it('retry after the route is full still returns the original 201', async () => {
    const body = booking({ pallets: 10 });
    const first = await book(body, 'fills-route');
    expect((await book(booking())).status).toBe(409);
    const retry = await book(body, 'fills-route');
    expect(retry.status).toBe(201);
    expect(retry.body).toEqual(first.body);
  });

  it('same key with different payload returns 422', async () => {
    const body = booking();
    await book(body, 'reused');
    expect((await book({ ...body, pallets: 2 }, 'reused')).status).toBe(422);
  });

  it('same reference with a new key returns 409, even when sent at once', async () => {
    const body = booking();
    const responses = await Promise.all(Array.from({ length: 10 }, () => book(body)));
    expect(statuses(responses)).toEqual({ 201: 1, 409: 9 });
    expect(responses.find(({ status }) => status === 409)!.body.message).toContain('already booked');
  });

  it('refused booking can succeed later with the same key', async () => {
    await t.dataSource.query(`UPDATE trucks SET status = 'BROKEN_DOWN' WHERE code LIKE 'TRK-1%'`);
    const body = booking();
    expect((await book(body, 'later')).status).toBe(409);
    await t.dataSource.query(`UPDATE trucks SET status = 'ACTIVE' WHERE code LIKE 'TRK-1%'`);
    expect((await book(body, 'later')).status).toBe(201);
  });

  it('never books a truck that arrives after the cargo spoils', async () => {
    expect((await book(booking({ spoilageAt: Date.now() + HOUR_MS }))).status).toBe(409);
  });

  it('never books a truck that has already arrived', async () => {
    await t.dataSource.query(`UPDATE trucks SET eta_at = $1 WHERE code LIKE 'TRK-1%'`, [Date.now() - HOUR_MS]);
    expect((await book(booking())).status).toBe(409);
  });

  it('mixed split bookings across zones do not deadlock', async () => {
    const responses = await Promise.all(
      Array.from({ length: 40 }, (_, i) => book(booking({ destinationHubCode: 'CTG', zone: i % 2 ? 'FROZEN' : 'CHILLED', pallets: 1 + (i % 7) }))),
    );
    expect(responses.every(({ status }) => status === 201 || status === 409)).toBe(true);
  });

  it('rejects invalid requests with a clear status', async () => {
    expect((await t.http.post(URL).send(booking())).status).toBe(400);
    expect((await book(booking({ pallets: 0 }))).status).toBe(400);
    expect((await book(booking({ originHubCode: 'XXX' }))).status).toBe(404);
    expect((await book(booking({ spoilageAt: Date.now() - 1 }))).status).toBe(400);
  });

  it('answers unusable bodies with a client error, not a server error', async () => {
    expect((await book(booking({ reference: 'NUL \u0000 inside' }))).status).toBe(400);
    expect((await book(booking({ customerName: 'x'.repeat(200_000) }))).status).toBe(413);
    expect((await t.http.post(URL).set('Content-Type', 'application/json').send('{"broken')).status).toBe(400);
  });

  it('lists shipments and writes an audit entry', async () => {
    const { body } = await book(booking({ customerName: 'Findable Foods' }));
    const list = await t.http.get(`${URL}?searchKey=findable&size=5`);
    expect(list.body).toMatchObject({ totalElements: 1, totalPages: 1, number: 0, size: 5, content: [{ id: body.id, status: 'BOOKED' }] });
    const audit = await t.http.get(`/api/1.0.0/audit-logs?entityId=${body.id}`);
    expect(audit.body.content).toEqual([expect.objectContaining({ action: 'SHIPMENT_BOOKED', outcome: 'ACCEPTED' })]);
  });
});
