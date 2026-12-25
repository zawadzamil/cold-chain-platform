import { createTestApp, expectLedgerBalanced, TestApp } from './support/test-app';

describe('Schema guarantees', () => {
  let t: TestApp;
  const one = async (sql: string) => (await t.dataSource.query(sql))[0];

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t?.close());

  it('rejects booked above capacity', async () => {
    await expect(t.dataSource.query('UPDATE truck_zones SET booked = capacity + 1')).rejects.toThrow('chk_truck_zones_booked');
  });

  it('rejects a second open incident for a truck', async () => {
    const { id } = await one('SELECT id FROM trucks LIMIT 1');
    const open = () => t.dataSource.query(`INSERT INTO incidents (truck_id, type, status, opened_at) VALUES ($1, 'BREAKDOWN', 'OPEN', 1)`, [id]);
    await open();
    await expect(open()).rejects.toThrow('uq_incidents_open_truck');
  });

  it('rejects a second approved plan for a case', async () => {
    const truck = await one('SELECT id FROM trucks LIMIT 1');
    const shipment = await one('SELECT id FROM shipments LIMIT 1');
    const incident = (
      await t.dataSource.query(`INSERT INTO incidents (truck_id, type, status, opened_at) VALUES ($1, 'BREAKDOWN', 'OPEN', 1) RETURNING id`, [truck.id])
    )[0];
    const rescueCase = (
      await t.dataSource.query(`INSERT INTO rescue_cases (incident_id, shipment_id, pallets, status) VALUES ($1, $2, 1, 'OPEN') RETURNING id`, [
        incident.id,
        shipment.id,
      ])
    )[0];
    const approve = () =>
      t.dataSource.query(
        `INSERT INTO rescue_plans (case_id, rank, score, rationale, ranked_by, status, legs) VALUES ($1, 1, 50, 'test', 'RULES', 'APPROVED', '[]')`,
        [rescueCase.id],
      );
    await approve();
    await expect(approve()).rejects.toThrow('uq_rescue_plans_approved_case');
  });

  it('rejects updating and deleting an audit log', async () => {
    await t.dataSource.query(`INSERT INTO audit_logs (actor, action, outcome, entity_type, entity_id) VALUES ('ops', 'TEST', 'ACCEPTED', 'test', '1')`);
    await expect(t.dataSource.query(`UPDATE audit_logs SET actor = 'someone else'`)).rejects.toThrow('append-only');
    await expect(t.dataSource.query('DELETE FROM audit_logs')).rejects.toThrow('append-only');
  });

  it('seed leaves a balanced ledger', async () => {
    expect((await one('SELECT COUNT(*)::int AS count FROM allocations')).count).toBeGreaterThan(0);
    await expectLedgerBalanced(t.dataSource);
  });

  it('reset twice gives the same 10 trucks', async () => {
    const codes = async () => (await t.dataSource.query('SELECT code FROM trucks ORDER BY code')).map((row: { code: string }) => row.code);
    const first = await codes();
    await t.reset();
    expect(first).toHaveLength(10);
    expect(await codes()).toEqual(first);
  });
});
