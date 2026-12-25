# Cold-Chain Capacity & Rescue Platform: Design

Status: approved 2026-12-25. Items marked *(call)* were settled while writing this up.

## Intent

First-round assignment for rajtech, due 2026-12-25. It must get its author shortlisted: correct under
concurrency, readable in review, and running after one Docker command.

**Goals:** solve the client's four problems (overselling and partial bookings, retry storms, slow or unsafe
triage, conflicting dispatchers) and let an evaluator see each one solved from the console.

**Non-goals:** auth, payments, cancellations, live GPS, maps, multi-region, multiple API instances.

**Anti-goals:** AI output that can move cargo unchecked; a cache or queue that can decide capacity; client
code copied into a public repo.

## Approaches

| Option | Trade-off |
|---|---|
| **Postgres row locks decide, Redis caches reads (picked)** | One source of truth, all-or-nothing by transaction. Bookings on one route and zone run one after another |
| Redis locks or counters | Fast, but locks can expire mid-booking and counters can drift from the database |
| Queue every booking | Smooths spikes, but callers wait for an answer, which causes more retries |

## Constraints

- TypeScript on both sides. `docker compose up --build` starts everything, with no `.env` and no API key.
- `README.md`: the command at the top, plus the AI agents used. `git-log.md`: the original agent log.
- Backend follows the author's NestJS layout; frontend follows their React admin layout, in TypeScript.
  Structure only: no file is copied from another project.

## Domain rules

- **Zones:** `FROZEN` (-25 to -15 °C) and `CHILLED` (2 to 8 °C). Cargo travels only in its own zone.
- **Bookable truck:** `ACTIVE`, same origin and destination hub, has the zone, `etaAt <= spoilageAt`.
- **Allocation:** the fullest single truck that still fits, otherwise split largest-free first *(call: keeps cargo together)*.
- **Alerts:** `TEMPERATURE` (zone, °C), `BREAKDOWN`, `TRAFFIC_DELAY` (total minutes behind schedule).
  An in-range temperature is recorded and changes nothing.
- **Incident:** at most one open per truck. Later alerts join it and may raise its severity:
  `TRAFFIC_DELAY` < `COOLING_FAILURE` < `BREAKDOWN`.
- **At risk:** after a breakdown or cooling failure, everything on the truck *(call: one failed zone fails the
  truck)*. After a delay, only shipments whose new ETA is past `spoilageAt`.
- **Rescue case:** one per incident and shipment, covering only the pallets on that truck.
- **Pickup deadline** *(call)*: cargo without cooling must be collected within 120 min (chilled) or 240 min
  (frozen) of the incident opening. Delays have none, because cooling still works.
- **Safe rescue truck:** `ACTIVE`, not the failed truck, same destination, right zone, free slots, within
  150 km, reaches the cargo before the pickup deadline, delivers before `spoilageAt`, and its detour does
  not spoil cargo it already carries. Travel at 50 km/h plus 20 min handover.
- **Recovery time:** each case records when plans were ready and when it was approved, so the client's
  "sub-minute recovery" claim is measured, not assumed.
- **Override:** approving any plan other than rank 1 requires a reason.

## Concurrency

- **Lock order everywhere:** `truck_zones` (by truck id, then zone), then `shipments`, then `rescue_cases`.
  Failing a truck locks its zones too, so a booking and a breakdown cannot miss each other.
- **Overselling backstop:** `CHECK (booked >= 0 AND booked <= capacity)`.
- **Idempotency:** the key is claimed inside the booking transaction with `INSERT ... ON CONFLICT DO NOTHING`.
  A concurrent duplicate waits, then gets the stored response. Same key with a different payload: 422.
  Failed bookings store nothing, so a retry can succeed later. A shipment reference is also unique, which
  covers partners that send a new key on each retry. Alerts deduplicate on `eventId`.
- **Approval:** first valid approval wins; later ones get 409 naming the winner. Everything is rechecked under
  lock. If the plan is no longer safe, nothing moves, plans are regenerated, and the caller gets 409.
- **Audit:** append-only, enforced by a trigger. Refused approvals are written after rollback, so they survive.

## AI boundary

Code generates and validates plans, and ranks them by rule immediately. After commit, a local model
(llama.cpp server, about 1B parameters) may reorder those plans and explain them. It sees only already-safe
plans and returns ids. A missing, unknown or repeated id, invalid JSON or a 20 s timeout keeps the rule
ranking. The console labels each ranking `AI` or `RULES` and always shows the computed facts.

## Parts

- **Backend:** NestJS 11, TypeORM 0.3, Postgres 18, Redis 8, Socket.IO, Swagger at `/api-docs`.
- **Frontend:** React 19, Vite, Ant Design 5, React Query 5. nginx serves it on port 3000 and proxies `/api`
  and `/socket.io`, so no API URL is baked in.
- **Pages:** Fleet, Bookings, Incidents, Audit, Simulator.
- **Simulator:** the backend fires real HTTP requests at its own API, then checks the database. Browsers cap
  parallel connections, so a browser-driven surge would not be a real one.
- Postgres and Redis publish no host ports, to avoid clashing with ones the evaluator already runs.

## Left to the builder

Visual detail, wording, file-private helpers, log messages.
