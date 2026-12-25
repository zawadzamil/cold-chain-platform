import { createServer, Server, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { envConfig } from '../src/constants/env.constant';
import { createTestApp, TestApp } from './support/test-app';

interface Case {
  id: string;
  version: number;
  status: string;
  shipment: { reference: string };
  plans: { id: string; rank: number; rankedBy: string; rationale: string; status: string }[];
}

const REVERSED = { ranking: ['P2', 'P1'].map((planId) => ({ planId, reason: `Reason for ${planId}` })) };

describe('AI ranking', () => {
  let t: TestApp;
  let model: Server;
  let waiting: ServerResponse[];
  let answerAtOnce: boolean;
  let prompts: string[];

  const answer = (response: ServerResponse, content: object = REVERSED) =>
    response.setHeader('content-type', 'application/json').end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }));
  const until = async <T>(read: () => Promise<T> | T, done: (value: T) => boolean): Promise<T> => {
    for (let i = 0; i < 100; i++) {
      const value = await read();
      if (done(value)) return value;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('Timed out waiting');
  };
  const breakDown = async (): Promise<string> =>
    (await t.http.post('/api/1.0.0/alerts').send({ eventId: `ranker-${Math.random()}`, truckCode: 'TRK-201', type: 'BREAKDOWN', recordedAt: Date.now() })).body
      .incidentId;
  const cases = async (id: string): Promise<Case[]> => (await t.http.get(`/api/1.0.0/incidents/${id}`)).body.cases;
  const rankedBy = (all: Case[]) => all.flatMap(({ plans }) => plans.map((plan) => plan.rankedBy));

  beforeAll(async () => {
    model = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        prompts.push(body);
        if (answerAtOnce) answer(response);
        else waiting.push(response);
      });
    });
    await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
    envConfig.AI_URL = `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
    t = await createTestApp();
  });
  beforeEach(async () => {
    [waiting, prompts, answerAtOnce] = [[], [], true];
    await t.reset();
  });
  afterEach(() => model.closeAllConnections());
  afterAll(async () => {
    await t?.close();
    model.close();
  });

  it('a valid reply reorders the plans and labels them AI', async () => {
    answerAtOnce = false;
    const id = await breakDown();
    const before = await cases(id);
    answerAtOnce = true;
    await until(
      () => waiting.length,
      (count) => count === 1,
    );
    answer(waiting[0]);

    const after = await until(
      () => cases(id),
      (all) => rankedBy(all).every((by) => by === 'AI'),
    );
    after.forEach((rescueCase, index) => {
      expect(rescueCase.plans.map((plan) => plan.id)).toEqual(before[index].plans.map((plan) => plan.id).reverse());
      expect(rescueCase.plans.map((plan) => plan.rationale)).toEqual(['Reason for P2', 'Reason for P1']);
      expect(rescueCase.version).toBe(before[index].version);
    });
  });

  it('asks for new plans to be ranked too', async () => {
    const id = await breakDown();
    const [first] = await until(
      () => cases(id),
      (all) => rankedBy(all).every((by) => by === 'AI'),
    );
    await t.http.post(`/api/1.0.0/rescue-cases/${first.id}/replan`);
    await until(
      () => cases(id),
      (all) => all[0].version > first.version && rankedBy(all).every((by) => by === 'AI'),
    );
    expect(prompts).toHaveLength(3);
  });

  it('a hanging model leaves the rules ranking and never delays an alert', async () => {
    answerAtOnce = false;
    const startedAt = Date.now();
    const id = await breakDown();
    expect(Date.now() - startedAt).toBeLessThan(2_000);
    expect(new Set(rankedBy(await cases(id)))).toEqual(new Set(['RULES']));
  });

  it('a reply that names an unknown plan changes nothing', async () => {
    answerAtOnce = false;
    const id = await breakDown();
    for (const turn of [1, 2]) {
      await until(
        () => waiting.length,
        (count) => count === turn,
      );
      answer(waiting[turn - 1], {
        ranking: [
          { planId: 'P1', reason: 'ok' },
          { planId: 'TRK-999', reason: 'Invented' },
        ],
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(new Set(rankedBy(await cases(id)))).toEqual(new Set(['RULES']));
  });

  it('a reply that arrives after the approval changes nothing', async () => {
    answerAtOnce = false;
    const id = await breakDown();
    await until(
      () => waiting.length,
      (count) => count === 1,
    );
    // Approve both, because either case may be the one being ranked.
    for (const { id: caseId, version, plans } of await cases(id))
      expect((await t.http.post(`/api/1.0.0/rescue-cases/${caseId}/approve`).send({ planId: plans[0].id, version, actor: 'Nadia' })).status).toBe(200);
    const approved = await cases(id);
    answer(waiting[0]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await cases(id)).toEqual(approved);
    expect(waiting).toHaveLength(1);
  });
});
