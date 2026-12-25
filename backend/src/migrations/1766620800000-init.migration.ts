import { MigrationInterface, QueryRunner } from 'typeorm';

const NOW_MS = `(EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint`;
const BASE = `
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at bigint NOT NULL DEFAULT ${NOW_MS},
  updated_at bigint NOT NULL DEFAULT ${NOW_MS}`;

export class Init1766620800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE hubs (${BASE},
        code varchar NOT NULL UNIQUE,
        name varchar NOT NULL,
        lat double precision NOT NULL,
        lng double precision NOT NULL
      );

      CREATE TABLE trucks (${BASE},
        code varchar NOT NULL UNIQUE,
        registration_number varchar NOT NULL,
        origin_hub_id uuid NOT NULL REFERENCES hubs (id),
        destination_hub_id uuid NOT NULL REFERENCES hubs (id),
        status varchar NOT NULL,
        lat double precision NOT NULL,
        lng double precision NOT NULL,
        scheduled_eta_at bigint NOT NULL,
        eta_at bigint NOT NULL,
        reliability double precision NOT NULL CHECK (reliability BETWEEN 0 AND 1)
      );
      CREATE INDEX idx_trucks_route ON trucks (origin_hub_id, destination_hub_id);

      CREATE TABLE truck_zones (${BASE},
        truck_id uuid NOT NULL REFERENCES trucks (id),
        zone varchar NOT NULL,
        capacity int NOT NULL,
        booked int NOT NULL DEFAULT 0,
        CONSTRAINT uq_truck_zones UNIQUE (truck_id, zone),
        CONSTRAINT chk_truck_zones_booked CHECK (booked >= 0 AND booked <= capacity)
      );

      CREATE TABLE shipments (${BASE},
        reference varchar NOT NULL CONSTRAINT uq_shipments_reference UNIQUE,
        customer_name varchar NOT NULL,
        cargo_type varchar NOT NULL,
        zone varchar NOT NULL,
        pallets int NOT NULL CHECK (pallets > 0),
        origin_hub_id uuid NOT NULL REFERENCES hubs (id),
        destination_hub_id uuid NOT NULL REFERENCES hubs (id),
        spoilage_at bigint NOT NULL,
        status varchar NOT NULL
      );
      CREATE INDEX idx_shipments_created_at ON shipments (created_at DESC);

      CREATE TABLE allocations (${BASE},
        shipment_id uuid NOT NULL REFERENCES shipments (id),
        truck_id uuid NOT NULL REFERENCES trucks (id),
        zone varchar NOT NULL,
        pallets int NOT NULL CHECK (pallets > 0),
        status varchar NOT NULL DEFAULT 'ACTIVE',
        source varchar NOT NULL
      );
      CREATE INDEX idx_allocations_truck ON allocations (truck_id, status);
      CREATE INDEX idx_allocations_shipment ON allocations (shipment_id);

      CREATE TABLE idempotency_records (
        key varchar PRIMARY KEY,
        request_hash varchar NOT NULL,
        response_body jsonb,
        created_at bigint NOT NULL DEFAULT ${NOW_MS}
      );

      CREATE TABLE incidents (${BASE},
        truck_id uuid NOT NULL REFERENCES trucks (id),
        type varchar NOT NULL,
        status varchar NOT NULL,
        alert_count int NOT NULL DEFAULT 0,
        opened_at bigint NOT NULL
      );
      CREATE UNIQUE INDEX uq_incidents_open_truck ON incidents (truck_id) WHERE status = 'OPEN';

      CREATE TABLE alerts (${BASE},
        event_id varchar NOT NULL CONSTRAINT uq_alerts_event UNIQUE,
        truck_id uuid NOT NULL REFERENCES trucks (id),
        incident_id uuid REFERENCES incidents (id),
        type varchar NOT NULL,
        payload jsonb NOT NULL
      );

      CREATE TABLE rescue_cases (${BASE},
        incident_id uuid NOT NULL REFERENCES incidents (id),
        shipment_id uuid NOT NULL REFERENCES shipments (id),
        pallets int NOT NULL CHECK (pallets > 0),
        pickup_deadline_at bigint,
        status varchar NOT NULL,
        version int NOT NULL DEFAULT 0,
        planned_at bigint,
        approved_by varchar,
        approved_at bigint
      );
      CREATE UNIQUE INDEX uq_rescue_cases_undecided ON rescue_cases (incident_id, shipment_id) WHERE status <> 'APPROVED';

      CREATE TABLE rescue_plans (${BASE},
        case_id uuid NOT NULL REFERENCES rescue_cases (id),
        rank int NOT NULL,
        score double precision NOT NULL,
        rationale text NOT NULL,
        ranked_by varchar NOT NULL,
        status varchar NOT NULL,
        legs jsonb NOT NULL
      );
      CREATE INDEX idx_rescue_plans_case ON rescue_plans (case_id);
      CREATE UNIQUE INDEX uq_rescue_plans_approved_case ON rescue_plans (case_id) WHERE status = 'APPROVED';

      CREATE TABLE audit_logs (${BASE},
        actor varchar NOT NULL,
        action varchar NOT NULL,
        outcome varchar NOT NULL,
        entity_type varchar NOT NULL,
        entity_id varchar NOT NULL,
        details jsonb NOT NULL DEFAULT '{}'
      );
      CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_id, created_at DESC);

      CREATE FUNCTION reject_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'audit_logs is append-only';
      END $$;
      CREATE TRIGGER trg_audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
        FOR EACH ROW EXECUTE FUNCTION reject_audit_change();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE audit_logs, rescue_plans, rescue_cases, alerts, incidents, idempotency_records, allocations, shipments, truck_zones, trucks, hubs;
      DROP FUNCTION reject_audit_change();
    `);
  }
}
