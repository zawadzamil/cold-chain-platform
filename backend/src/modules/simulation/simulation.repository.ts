import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** Checks results against the database itself, because a wrong API could also report wrong results. */
@Injectable()
export class SimulationRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** Zones whose counter is over capacity or disagrees with the cargo actually on board. */
  async countWrongZones(): Promise<number> {
    return await this.count(`
      SELECT COUNT(*) FROM (
        SELECT z.id FROM truck_zones z LEFT JOIN allocations a ON a.truck_id = z.truck_id AND a.zone = z.zone AND a.status = 'ACTIVE'
        GROUP BY z.id HAVING z.booked > z.capacity OR z.booked <> COALESCE(SUM(a.pallets), 0)
      ) wrong`);
  }

  async countPartialShipments(): Promise<number> {
    return await this.count(`
      SELECT COUNT(*) FROM (
        SELECT s.id FROM shipments s LEFT JOIN allocations a ON a.shipment_id = s.id AND a.status = 'ACTIVE'
        GROUP BY s.id HAVING s.pallets <> COALESCE(SUM(a.pallets), 0)
      ) partial`);
  }

  async countShipments(reference: string): Promise<number> {
    return await this.count('SELECT COUNT(*) FROM shipments WHERE reference LIKE $1', [reference]);
  }

  async countPallets(reference: string): Promise<number> {
    return await this.count(
      `SELECT COALESCE(SUM(a.pallets), 0) AS count FROM allocations a JOIN shipments s ON s.id = a.shipment_id WHERE a.status = 'ACTIVE' AND s.reference LIKE $1`,
      [reference],
    );
  }

  async countIncidents(): Promise<number> {
    return await this.count('SELECT COUNT(*) FROM incidents');
  }

  async countAlerts(): Promise<number> {
    return await this.count('SELECT COALESCE(SUM(alert_count), 0) AS count FROM incidents');
  }

  /** Slowest time from the incident opening to safe plans, or null if any case has none. */
  async getRecoveryMs(): Promise<number | null> {
    const [{ ms }] = await this.dataSource.query(`
      SELECT CASE WHEN bool_and(c.planned_at IS NOT NULL) THEN MAX(c.planned_at - i.opened_at)::int END AS ms
      FROM rescue_cases c JOIN incidents i ON i.id = c.incident_id`);
    return ms;
  }

  async countAudits(entityId: string, outcome: string): Promise<number> {
    return await this.count('SELECT COUNT(*) FROM audit_logs WHERE entity_id = $1 AND outcome = $2', [entityId, outcome]);
  }

  private async count(sql: string, parameters: string[] = []): Promise<number> {
    const [{ count }] = await this.dataSource.query(sql, parameters);
    return Number(count);
  }
}
