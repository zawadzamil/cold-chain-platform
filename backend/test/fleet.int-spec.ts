import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';
import { createTestApp, TestApp } from './support/test-app';

describe('Fleet', () => {
  let t: TestApp;
  let socket: Socket | undefined;
  const book = () =>
    t.http
      .post('/api/1.0.0/shipments')
      .set('Idempotency-Key', `fleet-${Math.random()}`)
      .send({
        reference: `FLEET-${Math.random()}`,
        customerName: 'Fleet Test',
        cargoType: 'FOOD',
        zone: 'FROZEN',
        pallets: 4,
        originHubCode: 'DHK',
        destinationHubCode: 'SYL',
        spoilageAt: Date.now() + 36_000_000,
      });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterEach(() => void socket?.disconnect());
  afterAll(() => t?.close());

  it('shows the new booked count straight after a booking', async () => {
    const truck102 = async () => (await t.http.get('/api/1.0.0/trucks')).body.find(({ code }: { code: string }) => code === 'TRK-102');
    expect(await truck102()).toMatchObject({
      status: 'ACTIVE',
      origin: { code: 'DHK', name: 'Dhaka' },
      destination: { code: 'SYL', name: 'Sylhet' },
      zones: [{ zone: 'FROZEN', capacity: 4, booked: 0 }],
    });
    expect((await book()).status).toBe(201);
    expect((await truck102()).zones).toEqual([{ zone: 'FROZEN', capacity: 4, booked: 4 }]);
  });

  it('summarises usable space and open problems', async () => {
    expect((await t.http.get('/api/1.0.0/overview')).body).toEqual({
      activeTrucks: 10,
      failedTrucks: 0,
      freeSlots: { FROZEN: 32, CHILLED: 38 },
      openIncidents: 0,
      openCases: 0,
    });
  });

  it('lists hubs by code', async () => {
    const { body } = await t.http.get('/api/1.0.0/hubs');
    expect(body.map(({ code }: { code: string }) => code)).toEqual(['CTG', 'DHK', 'KHL', 'SYL']);
  });

  it('tells connected consoles about a committed booking', async () => {
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    const client = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], reconnection: false });
    socket = client;
    await new Promise<void>((resolve, reject) => client.on('connect', resolve).on('connect_error', reject));

    const topics: string[] = [];
    const received = new Promise<void>((resolve) =>
      client.on('changed', ({ topic }) => {
        topics.push(topic);
        if (topics.length === 2) resolve();
      }),
    );
    await book();
    await received;
    expect(topics.sort()).toEqual(['fleet', 'shipments']);
  });
});
