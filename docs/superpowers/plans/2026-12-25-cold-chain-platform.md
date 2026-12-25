# Cold-Chain Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A cold-chain booking and rescue platform that never oversells, never double-books and never double-dispatches, started by one Docker command.

**Architecture:** A NestJS API where Postgres row locks and constraints make every decision and Redis only caches reads. Pure functions hold the allocation and rescue-safety rules. A React console shows live state and runs the four failure scenarios.

**Tech Stack:** NestJS 11, TypeORM 0.3, Postgres 18, Redis 8, Socket.IO 4, Jest 30, React 19, Vite 6, Ant Design 5, React Query 5, llama.cpp server.

**Spec:** `docs/superpowers/specs/2026-12-25-cold-chain-platform-design.md`

## Global Constraints

- Do not open or copy from other projects on this machine. The conventions needed are below.
- TypeScript `^5.8`, Nest `^11`, TypeORM `^0.3.31`, antd `^5`, Vite `^6`. Newer majors exist; do not use them.
- npm with a committed `package-lock.json`. C: is nearly full, so install with `--cache D:/AI/.npm-cache`.
- Prettier: single quotes, trailing commas, width 160. Backend files are `kebab-case`.
- **Backend layout:** `src/modules/<name>/` holds `<name>.module.ts`, `.controller.ts`, `.service.ts`, `.repository.ts`, `dto/`, `entities/`. Shared code goes in `src/common`, `configs`, `constants`, `enums`, `exceptions`, `payloads`, `seeder`.
- Repositories are `@Injectable()` classes extending `Repository<Entity>` with `super(Entity, dataSource.createEntityManager())`. Multi-table writes use `dataSource.transaction(async (manager) => ...)`.
- Controllers use `@Controller(`${API_PREFIX}/<name>`)`, with `API_PREFIX = 'api/1.0.0'` and Swagger decorators. DTOs use class-validator with messages.
- Entities: UUID ids, snake_case columns, `createdAt`/`updatedAt` as bigint milliseconds read back as numbers through one shared column transformer.
- Errors extend `BaseException` and leave through one global filter as `{ status, timestamp, message, errors, path }`. Unexpected errors return a generic 500 message.
- Lists return `{ content, totalElements, totalPages, number, size }` with 0-based `page` and `size` (default 10, max 100).
- **Frontend layout:** `src/pages/<name>/<Name>View.tsx`, `components/<name>/`, `hooks/<name>/use<Name>Query.ts` and `use<Name>Mutation.ts`, `services/<Name>Service.ts` (static methods), `constant/APIUrl.ts`, `constant/QueryKey.ts`, `rest-handlers/publicAPI.ts`, `routes/`.
- Lock order: `truck_zones` (truck id, zone), then `shipments`, then `rescue_cases`. No exceptions.
- Sockets emit and caches clear only after commit.
- Commit after each task with the session's attribution line.

## Review Focus

1. A partner retries a booking after the trucks have filled up: it gets its original 201, not "no capacity" (Task 2).
2. A truck breaks down while a booking on it is in flight: the cargo is either not booked there or gets a rescue case, never neither (Task 5).
3. A shipment split over two trucks loses both: two cases, each moving only its own pallets (Task 6).
4. The rescue truck fills up between proposal and approval: nothing moves, and fresh plans appear (Task 6).
5. The AI returns an invented plan id, or hangs: the rule ranking stands (Task 11).

## File Structure

```
backend/src/
  main.ts  app.module.ts  common/  configs/  constants/  enums/  exceptions/  payloads/  migrations/  seeder/
  modules/hub/          entity
  modules/truck/        Truck and TruckZone entities, fleet reads, lockZones
  modules/shipment/     Shipment and Allocation entities, booking, allocate-pallets.ts
  modules/idempotency/  claim and complete
  modules/incident/     alert intake, Alert and Incident entities
  modules/rescue/       RescueCase and RescuePlan entities, rescue-planner.ts, approval, plan-ranker.service.ts
  modules/audit/        append-only log
  modules/cache/        versioned read cache
  modules/socket/       gateway
  modules/simulation/   scenarios and reset
backend/test/           integration suites, one per concern
frontend/src/           layout as above
docker-compose.yml  .github/workflows/ci.yml  README.md  git-log.md
```

---

### Task 1: Backend base, schema, seed and test harness

**Files:** Create the backend scaffold, all entities and enums, `src/migrations/*-init.migration.ts`, `src/seeder/demo.seeder.ts`, `test/support/test-app.ts`, `test/schema.int-spec.ts`, `scripts/test-db.mjs`, root `.gitignore`.

**Interfaces (Produces):**
- Enums: `TemperatureZone {FROZEN, CHILLED}`, `TruckStatus {ACTIVE, COOLING_FAILED, BROKEN_DOWN}`, `ShipmentStatus {BOOKED, AT_RISK, RESCUED}`, `CargoType {PHARMA, SEAFOOD, FOOD}`, `AllocationStatus {ACTIVE, RELEASED}`, `AllocationSource {BOOKING, RESCUE}`, `AlertType {TEMPERATURE, BREAKDOWN, TRAFFIC_DELAY}`, `IncidentType {TRAFFIC_DELAY, COOLING_FAILURE, BREAKDOWN}`, `IncidentStatus {OPEN, RESOLVED}`, `RescueCaseStatus {OPEN, APPROVED, UNRESCUABLE}`, `RescuePlanStatus {PROPOSED, APPROVED, SUPERSEDED}`, `RankedBy {RULES, AI}`
- `DemoSeeder.reset(): Promise<void>` truncates and reseeds in one transaction. `DemoSeeder.seedIfEmpty()` runs at startup.
- `createTestApp(): Promise<{ app, dataSource, http, close }>` uses its own database, `coldchain_test_${JEST_WORKER_ID}`, so suites can run in parallel.
- `expectLedgerBalanced(dataSource)` asserts that every `truck_zones.booked` equals the sum of its `ACTIVE` allocations, and that every shipment's `ACTIVE` pallets equal `shipment.pallets`.

**Tables** (besides ids and timestamps):

| Table | Columns and constraints |
|---|---|
| `hubs` | `code` unique, `name`, `lat`, `lng` |
| `trucks` | `code` unique, `registration_number`, `origin_hub_id`, `destination_hub_id`, `status`, `lat`, `lng`, `scheduled_eta_at`, `eta_at`, `reliability` (0 to 1) |
| `truck_zones` | `truck_id`, `zone`, `capacity`, `booked`; unique (`truck_id`, `zone`); `CHECK (booked >= 0 AND booked <= capacity)` |
| `shipments` | `reference` unique, `customer_name`, `cargo_type`, `zone`, `pallets > 0`, both hub ids, `spoilage_at`, `status` |
| `allocations` | `shipment_id`, `truck_id`, `zone`, `pallets > 0`, `status`, `source`; index (`truck_id`, `status`) |
| `idempotency_records` | `key` primary key, `request_hash`, `status_code`, `response_body` jsonb |
| `incidents` | `truck_id`, `type`, `status`, `alert_count`, `opened_at`; unique (`truck_id`) `WHERE status = 'OPEN'` |
| `alerts` | `event_id` unique, `truck_id`, `incident_id` nullable, `type`, `payload` jsonb |
| `rescue_cases` | `incident_id`, `shipment_id`, `pallets`, `pickup_deadline_at` nullable, `status`, `version`, `planned_at`, `approved_by`, `approved_at`; unique (`incident_id`, `shipment_id`) |
| `rescue_plans` | `case_id`, `rank`, `score`, `rationale`, `ranked_by`, `status`, `legs` jsonb `[{ truckId, truckCode, pallets, distanceKm, pickupAt, deliverAt }]`; unique (`case_id`) `WHERE status = 'APPROVED'` |
| `audit_logs` | `actor`, `action`, `outcome` (`ACCEPTED` or `REFUSED`), `entity_type`, `entity_id`, `details` jsonb; trigger rejects UPDATE and DELETE |

**Seed** (times relative to now; ETA +4 h, spoilage +10 h):
- Hubs `DHK` (23.81, 90.41), `CTG` (22.36, 91.78), `SYL` (24.89, 91.87), `KHL` (22.85, 89.54).
- Surge route `DHK` to `SYL`: `TRK-101` FROZEN 6 and `TRK-102` FROZEN 4, both empty (the brief's 6 + 4 case).
- Rescue route `DHK` to `CTG`: `TRK-201` at (23.46, 91.18), CHILLED 8 and FROZEN 6, carrying `PHARMA-001` (6 chilled) and `SEAFOOD-001` (4 frozen).
- Same route, within 60 km of `TRK-201`: `TRK-202` CHILLED 8; `TRK-203` and `TRK-204` CHILLED 4 each; `TRK-205` FROZEN 6; `TRK-206` FROZEN 4. Further than 150 km: `TRK-207` CHILLED 10.
- `KHL` to `DHK`: `TRK-301` CHILLED 10 and FROZEN 10.

- [ ] **Step 1:** Run `git status` in `D:\AI`. The repo already exists. Extend `.gitignore` with `node_modules`, `dist`, `.env`, `.npm-cache`, `.pgtest`, `coverage`, `*.pdf`.
- [ ] **Step 2:** Scaffold `backend/`. `databaseConfig` uses `synchronize: false, migrationsRun: true`. Settings come from env with working defaults. `GET /health` runs `SELECT 1`.
- [ ] **Step 3:** Write `scripts/test-db.mjs start|stop`: `initdb` and `pg_ctl` from `C:/Program Files/PostgreSQL/18/bin`, data in `D:/AI/.pgtest`, port 5544, trust auth, listening on localhost only. It must never touch the server on 5432. If `TEST_DB_HOST` is set (CI), do nothing.
- [ ] **Step 4:** Write failing tests in `test/schema.int-spec.ts`: `rejects booked above capacity`, `rejects a second open incident for a truck`, `rejects a second approved plan for a case`, `rejects updating and deleting an audit log`, `seed leaves a balanced ledger`, `reset twice gives the same 10 trucks`.
- [ ] **Step 5:** Write entities, migration and seeder. Run `npm run test:int -- schema`. Expected: 6 passed.
- [ ] **Step 6:** Commit `feat: add backend base, schema and demo seed`.

### Task 2: Atomic, idempotent booking

**Files:** Create `modules/shipment/allocate-pallets.ts` with its `.spec.ts`, the shipment and idempotency modules, `modules/audit/`, `modules/truck/truck-zone.repository.ts`, `test/booking.int-spec.ts`.

**Interfaces (Produces):**
- `allocatePallets(pallets: number, trucks: { truckId: string; free: number }[]): { truckId: string; pallets: number }[] | null`
- `TruckZoneRepository.lockZones(manager, where: { truckIds: string[]; zone?: TemperatureZone }): Promise<TruckZone[]>` uses `ORDER BY truck_id, zone FOR UPDATE`
- `IdempotencyService.execute<T>(manager, key, payload, work: () => Promise<T>): Promise<{ replayed: boolean; body: T }>`
- `AuditService.record(entry, manager?)`
- `POST /shipments` with header `Idempotency-Key` and body `{ reference, customerName, cargoType, zone, pallets, originHubCode, destinationHubCode, spoilageAt }` returns 201 `{ id, reference, status, allocations: [{ truckCode, pallets }] }`. A replay returns the same 201 and body plus header `Idempotency-Replayed: true`.
- `GET /shipments?page&size&status&searchKey`, `GET /audit-logs?page&size&entityId`

- [ ] **Step 1:** Write failing unit tests for `allocatePallets`:

```ts
const trucks = [{ truckId: 'a', free: 6 }, { truckId: 'b', free: 4 }];
expect(allocatePallets(4, trucks)).toEqual([{ truckId: 'b', pallets: 4 }]);
expect(allocatePallets(10, trucks)).toEqual([{ truckId: 'a', pallets: 6 }, { truckId: 'b', pallets: 4 }]);
expect(allocatePallets(11, trucks)).toBeNull();
```

- [ ] **Step 2:** Implement `allocatePallets`: the smallest `free` that fits, otherwise largest first. Ties break on `truckId`. Run `npm test`. Expected: PASS.
- [ ] **Step 3:** Write failing integration tests. Each ends with `expectLedgerBalanced`.
  - `200 concurrent 1-pallet bookings for 10 slots`: exactly 10 return 201, 190 return 409, booked total is 10
  - `10 pallets split 6 and 4 across two trucks`
  - `two concurrent 6-pallet bookings for 10 slots`: one 201, one 409, no partial allocation
  - `50 concurrent requests with one key`: all 201 with the same `id`, one shipment row
  - `retry after the route is full still returns the original 201`
  - `same key with different payload returns 422`
  - `same reference with a new key returns 409`
  - `refused booking can succeed later with the same key`
  - `opposite-order split bookings do not deadlock`: 40 mixed bookings, no 500
  - `missing Idempotency-Key, 0 pallets, unknown hub, past spoilageAt` return 400, 400, 404, 400
- [ ] **Step 4:** Implement. Inside one transaction: claim the key, find candidate truck ids, `lockZones`, re-read truck status and ETA, allocate, update `booked`, insert shipment, allocations and audit, store the response. Hash the payload as SHA-256 of JSON with sorted keys. Set `SET LOCAL lock_timeout = '5s'` and map Postgres `55P03` to 503 and `40P01` to one retry.
- [ ] **Step 5:** Run `npm run test:int -- booking`. Expected: 10 passed. Commit `feat: add atomic idempotent booking`.

### Task 3: Fleet reads, cache and live updates

**Files:** Create `modules/truck/truck.{controller,service,module}.ts`, `modules/cache/`, `modules/socket/socket.gateway.ts`, `test/fleet.int-spec.ts`.

**Interfaces (Produces):**
- `GET /trucks` returns `[{ id, code, registrationNumber, origin, destination, status, etaAt, reliability, zones: [{ zone, capacity, booked }] }]`; `GET /hubs`
- `GET /overview` returns `{ activeTrucks, failedTrucks, freeSlots: { FROZEN, CHILLED }, openIncidents, openCases }`
- `CacheService.getOrLoad<T>(name: string, load: () => Promise<T>): Promise<T>` and `CacheService.invalidate(): Promise<void>`
- `SocketGateway.emitChanged(topic: 'fleet' | 'shipments' | 'incidents')` emits event `changed` with `{ topic }` on the default namespace

The cache key includes a version read before the database query, and `invalidate()` increments that version, so a slow reader cannot store old data under the new version. TTL is 5 s. With Redis down, `getOrLoad` calls `load` directly and never waits for a reconnect.

- [ ] **Step 1:** Write failing tests: `fleet shows new booked count straight after a booking`, `reads work with Redis unreachable` (in under 1 s), and a unit test with a fake Redis: `a load that started before invalidate is not served after it`.
- [ ] **Step 2:** Implement, and call `invalidate` and `emitChanged` after a booking commits. Redis is not installed locally, so CI runs the real Redis path.
- [ ] **Step 3:** Run `npm test` and `npm run test:int -- fleet` in parallel. Expected: PASS. Commit `feat: add cached fleet reads and live updates`.

### Task 4: Rescue safety rules (pure)

**Files:** Create `modules/rescue/rescue-planner.ts` with its `.spec.ts`, `constants/rescue.constant.ts`.

**Interfaces (Produces):**

```ts
interface CargoAtRisk { sourceTruckId: string; zone: TemperatureZone; pallets: number; lat: number; lng: number;
  destinationHubId: string; destLat: number; destLng: number; spoilageAt: number; pickupDeadlineAt: number | null }
interface RescueTruck { id: string; code: string; status: TruckStatus; destinationHubId: string; lat: number; lng: number;
  reliability: number; free: Partial<Record<TemperatureZone, number>>; earliestSpoilageAt: number | null }
type RejectReason = 'SAME_TRUCK' | 'NOT_ACTIVE' | 'OTHER_DESTINATION' | 'WRONG_ZONE' | 'NO_FREE_SLOTS' | 'TOO_FAR'
  | 'MISSES_PICKUP' | 'MISSES_DELIVERY' | 'SPOILS_OWN_CARGO';
checkTruck(cargo, truck, now): { ok: true; distanceKm; pickupAt; deliverAt } | { ok: false; reason: RejectReason }
planRescue(cargo, trucks, now): { plans: PlanDraft[]; rejected: { truckCode: string; reason: RejectReason }[] }
isPlanStillSafe(cargo, legs, trucks, now): boolean
// PlanDraft = { legs: RescueLeg[]; score: number; rationale: string }
```

- Constants: 150 km, 50 km/h, 20 min handover, hold 120 min chilled and 240 min frozen, at most 5 plans.
- `pickupAt = now + drive to cargo`; `deliverAt = pickupAt + handover + drive from cargo to destination`. Distance is haversine.
- Plans: one per safe truck that fits everything, plus one split (most free first) when at least two safe trucks together fit.
- Score out of 100: 50 × slack (spoilage minus latest delivery, capped at 6 h) + 30 × closeness (1 − farthest km / 150) + 10 × lowest reliability + 10 if one truck. Ties break on truck code.

- [ ] **Step 1:** Write failing tests: one per `RejectReason`; `prefers a single truck over a split when otherwise equal`; `offers a split when no truck fits alone`; `returns no plans when total capacity is short`; `same input gives the same order`; `delay cargo has no pickup deadline`; `isPlanStillSafe is false once a leg's truck lacks slots`.
- [ ] **Step 2:** Implement, run `npm test -- rescue-planner`. Expected: PASS. Commit `feat: add deterministic rescue planner`.

### Task 5: Alerts, incidents and rescue cases

**Files:** Create `modules/incident/`, `modules/rescue/rescue-case.service.ts`, `test/incident.int-spec.ts`.

**Interfaces:**
- Consumes: `lockZones`, `planRescue`, `AuditService`, `CacheService`, `SocketGateway`.
- Produces: `POST /alerts` with `{ eventId, truckCode, type, zone?, temperatureC?, delayMinutes?, recordedAt }` returns 202 `{ alertId, incidentId: string | null, duplicate: boolean }`
- `GET /incidents?page&size&status`; `GET /incidents/:id` returns the incident with `cases: [{ id, shipment, pallets, pickupDeadlineAt, status, version, approvedBy, plans, rejected }]`. `rejected` is computed on read.
- `RescueCaseService.replan(manager, caseId): Promise<void>` supersedes `PROPOSED` plans, inserts new ones, bumps `version`, sets `OPEN` or `UNRESCUABLE`
- `POST /rescue-cases/:id/replan` returns the updated case

- [ ] **Step 1:** Write failing integration tests:
  - `breakdown opens one incident with a case for each shipment` (`PHARMA-001`, `SEAFOOD-001`, both with plans)
  - `100 concurrent alerts with different eventIds open one incident`, with `alertCount` 100
  - `20 concurrent copies of one eventId count once`
  - `in-range temperature changes nothing`; `out-of-range temperature fails the truck`
  - `short delay moves the ETA and opens no case`; `long delay opens a case`; `repeating the same delay does not add up`
  - `breakdown during a delay incident raises severity and adds the missing cases`
  - `breakdown racing 30 bookings leaves no BOOKED shipment on the failed truck without a case`
  - `alert for an already emptied failed truck does not open a new incident`
  - `unknown truck`, `TEMPERATURE without temperatureC` return 404, 400
- [ ] **Step 2:** Implement. In one transaction: insert the alert `ON CONFLICT DO NOTHING`, `lockZones` for the truck, update the truck, upsert the incident, mark shipments `AT_RISK`, create cases, `replan` each. An incident with no cases is `RESOLVED` at once.
- [ ] **Step 3:** Run `npm run test:int -- incident`. Expected: PASS. Commit `feat: add alert intake and automatic triage`.

### Task 6: Approval with one winner

**Files:** Create `modules/rescue/rescue.{controller,service}.ts`, `test/approval.int-spec.ts`.

**Interfaces (Produces):** `POST /rescue-cases/:id/approve` with `{ planId, version, actor, reason? }` returns 200 with the case. Audit actions: `RESCUE_APPROVED`, `RESCUE_OVERRIDDEN`.

- [ ] **Step 1:** Write failing integration tests, each ending with `expectLedgerBalanced`:
  - `20 managers approving competing plans at once`: one 200, 19 return 409 naming the winner, 1 `ACCEPTED` and 19 `REFUSED` audit rows
  - `approving one shipment leaves the other shipment's case open`, and the incident resolves only after both
  - `shipment split over two failed trucks gets two cases, each moving only its own pallets`
  - `rescue truck filled after proposal`: 409, no pallets moved, case has new plans and a higher version
  - `rescue truck failed after proposal`: 409, and it is absent from the new plans
  - `two cases racing for the same last slots never oversell`
  - `rank 2 without a reason returns 400, with a reason is audited as an override`
  - `stale version returns 409`; `plan from another case returns 404`
- [ ] **Step 2:** Implement. Read leg and source truck ids, `lockZones` for all of them, lock the shipment, then the case. Check status, version and `isPlanStillSafe`. Then release the source allocations, add rescue ones, move `booked`, extend each rescue truck's `etaAt` and `scheduledEtaAt` to at least `deliverAt`, supersede other plans, and resolve the incident when no case is `OPEN` or `UNRESCUABLE`. Set the shipment `RESCUED` only when it has no other open case. Write refusals and run `replan` in a separate transaction after rollback.
- [ ] **Step 3:** Run `npm run test:int -- approval`. Expected: PASS. Commit `feat: add single-winner rescue approval`.

### Task 7: Simulator

**Files:** Create `modules/simulation/`, `test/simulation.int-spec.ts`.

**Interfaces (Produces):** each call resets demo data, sends real HTTP requests to `http://127.0.0.1:${SERVER_PORT}`, and returns `{ sent, statusCounts: Record<string, number>, p50Ms, p95Ms, durationMs, checks: { label: string; passed: boolean }[] }`.
- `POST /simulations/surge` `{ requests: 1-500 }`, `/retry-storm` `{ copies: 1-200 }`, `/alert-storm` `{ alerts: 1-500 }`, `/dispatcher-conflict` `{ managers: 2-50 }`; `POST /simulations/reset`
- A second scenario while one is running returns 409.

- [ ] **Step 1:** Write a failing test per scenario, asserting that every `checks[].passed` is true and `statusCounts` matches Tasks 2, 5 and 6, plus `second concurrent run returns 409`.
- [ ] **Step 2:** Implement, with checks read from the database rather than from responses. Run `npm run test:int -- simulation`. Expected: PASS. Commit `feat: add failure simulator`.

### Task 8: Console shell, Fleet and Bookings

**Files:** Create `frontend/` with the shell, `pages/fleet`, `pages/bookings`, and their hooks, services and components.

**Interfaces (Produces):** `useLiveUpdates()` maps `changed` topics to React Query invalidations. `getErrorMessage(error: unknown): string`. `CapacityMeter({ zone, booked, capacity })`. `ActorSelect` stores the current manager's name locally.

- [ ] **Step 1:** Scaffold with `strict: true`. The Vite dev server proxies `/api` and `/socket.io` (with `ws: true`) to port 7080.
- [ ] **Step 2:** Build the shell: sidebar, connection indicator, `ActorSelect`, "Reset demo data" with a confirmation.
- [ ] **Step 3:** Fleet: overview stats, truck table with zone meters, status and ETA. Status is never shown by colour alone.
- [ ] **Step 4:** Bookings: filterable table and a booking form. The form makes one `Idempotency-Key` when opened and keeps it across retries. It shows the resulting split.
- [ ] **Step 5:** Run `npm run build` and `npm run lint` in parallel, then check both pages in the browser at 1440 and 390 px, including empty, loading and API-down states. Commit `feat: add console with fleet and bookings`.

### Task 9: Incidents, Audit and Simulator pages

**Files:** Create `pages/{incidents,audit,simulator}` with their hooks, services and components.

- [ ] **Step 1:** Incidents: list plus detail. Each case shows a countdown to its deadline, ranked plans with computed facts, `AI` or `RULES` label, rejected trucks with plain-language reasons, and Approve. The incident header shows time from first alert to plans ready and to approval, because the client sells sub-minute recovery. Choosing a lower plan asks for a reason. A 409 shows the server's message and refreshes the case.
- [ ] **Step 2:** Audit: table showing refused attempts as clearly as accepted ones.
- [ ] **Step 3:** Simulator: one card per client problem, saying what goes wrong today, a "Reset data and run" button, then status counts, latency and pass or fail checks.
- [ ] **Step 4:** Build and lint in parallel. In the browser, run all four scenarios and approve a rescue with a second tab open. The second tab must update without a reload. Commit `feat: add incidents, audit and simulator pages`.

### Task 10: Docker, CI and README

**Files:** Create both Dockerfiles, both `.dockerignore`, `frontend/nginx.conf`, `docker-compose.yml`, `.github/workflows/ci.yml`, `README.md`.

- [ ] **Step 1:** Backend image: multi-stage `node:22-alpine`, `npm ci`, non-root, runs `node dist/main`. Frontend image: Vite build, then `nginx:alpine` with the two proxies and SPA fallback.
- [ ] **Step 2:** Compose: `postgres:18-alpine` (volume at `/var/lib/postgresql`, which 18 requires), `redis:8-alpine`, `backend` on 7080, `frontend` on 3000. Health checks gate startup order. Only 3000 and 7080 are published.
- [ ] **Step 3:** CI has parallel jobs: `backend` (lint, unit, integration with Postgres and Redis services), `frontend` (lint, build), `compose` (`docker compose up --build -d --wait`, then curl `/`, `/api/1.0.0/trucks` and `/simulations/surge` through port 3000, failing unless every check passed; print logs on failure).
- [ ] **Step 4:** README: the command first, then URLs, a two-minute tour of the four scenarios, how each problem is solved, decisions and trade-offs, known limits, tests, and AI agents used (Claude Code).
- [ ] **Step 5:** Commit `chore: add docker, ci and readme`. Ask the user to create the public repo and push. Docker is not installed here, so the command is unproven until the `compose` job passes. Say so.

### Task 11: Local AI ranking

**Files:** Create `modules/rescue/plan-ranker.service.ts` with its `.spec.ts`, `test/ranker.int-spec.ts`; modify `docker-compose.yml`, `README.md`.

**Interfaces (Produces):** `parseRanking(raw: string, planIds: string[]): { planId: string; reason: string }[] | null`. `PlanRankerService.rank(caseId: string): Promise<void>` never throws.

- [ ] **Step 1:** Write failing tests. Unit, for `parseRanking`: a valid reply; an invented id, a repeated id, a missing id and non-JSON all return null; reasons are cut to 280 characters. Integration, with a stub HTTP server: `valid reply reorders plans and labels them AI`, `hanging model leaves RULES ranking and never delays POST /alerts`, `reply arriving after approval changes nothing`.
- [ ] **Step 2:** Implement against `${AI_URL}/v1/chat/completions` with a JSON schema response format, temperature 0 and a 20 s timeout. Label plans `P1` to `P5` in the prompt and map them back. Run after commit, one case at a time. Write only if the case is still `OPEN` at the same `version`. An empty `AI_URL` turns it off.
- [ ] **Step 3:** Add compose service `ai`: the llama.cpp `server` image with a 1B instruct GGUF at Q4, model cached in a volume. First confirm the current image tag, flags and model file from their official pages. The backend must not depend on `ai`, and CI's `--wait` must not wait for the model.
- [ ] **Step 4:** Run the ranker suites. Expected: PASS. Update the README's AI section, including the first-run download. Commit `feat: add local AI ranking with rule fallback`.

### Task 12: Final check and submission files

- [ ] **Step 1:** Run lint, unit, integration and frontend build in parallel. Start the app and walk through the README tour exactly as written.
- [ ] **Step 2:** Review the whole branch and fix real findings.
- [ ] **Step 3:** Ask the user to export the agent logs with `/export` into `git-log.md`: the design session and the build session. Search the result for client code, email addresses and secrets. Show the user anything found and let them decide. Never edit the log silently; state any removal at the top of the file.
- [ ] **Step 4:** After the user pushes, confirm all CI jobs pass. The user sends the repository link to `assistant.hr@rajtechbd.com`.

**If time runs short:** trim visual work in Tasks 8 and 9. Do not skip Task 11: the brief lists an AI-assisted planner as core scope. Never skip Tasks 10 or 12.
