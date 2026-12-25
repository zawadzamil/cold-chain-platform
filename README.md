# ColdLane: cold-chain booking and emergency rescue

```bash
docker compose up --build
```

That is the only step after `git pull`: no `.env` to create, no API key, no local Node or database. It builds both apps,
migrates and seeds the database, and starts everything. Add `-d` to run it in the background. All settings are in the
committed [`docker.env`](docker.env), with demo-only values.

| | |
|---|---|
| Operations console | http://localhost:3000 |
| API documentation (Swagger) | http://localhost:7080/api-docs |

**AI coding agent used to build this:** Claude Code (Anthropic). The original, unmodified agent log is in [`git-log.md`](git-log.md).

---

## Contents

- [What this is](#what-this-is)
- [Before you start](#before-you-start)
- [See it work in two minutes](#see-it-work-in-two-minutes)
- [How each client problem is solved](#how-each-client-problem-is-solved)
- [Brief requirements, and where they are met](#brief-requirements-and-where-they-are-met)
- [Architecture](#architecture)
- [API at a glance](#api-at-a-glance)
- [Project layout](#project-layout)
- [Decisions and trade-offs](#decisions-and-trade-offs)
- [Known limits](#known-limits)
- [Tests and CI](#tests-and-ci)
- [Stopping, resetting and troubleshooting](#stopping-resetting-and-troubleshooting)

## What this is

A working prototype of a B2B platform that sells **individual temperature-controlled pallet slots** (frozen −20 °C,
chilled 2–8 °C) on refrigerated trucks running between hubs (Dhaka, Chattogram, Sylhet, Khulna). It also **rescues cargo**
when a truck breaks down, loses cooling, or is delayed toward the cargo's spoilage time.

It focuses on the four problems in the brief: overselling under surge, duplicate retries, slow and risky triage, and
conflicting dispatcher approvals. Each one has a one-click scenario in the console that proves it holds.

## Before you start

- Docker with Compose v2 (Docker Desktop on Windows or macOS).
- Ports **3000** and **7080** free.
- About 4 GB of free disk for the images and the AI model.

The first start downloads a small local AI model (Qwen2.5 1.5B, about 1.1 GB) in the background. You can use everything in
the meantime: rescue plans are ranked by rules until the model is ready. Nothing is sent to a paid API.

## See it work in two minutes

Open **Simulator** in the console and run the four cards. Each card sends real HTTP requests to the API, then checks the
database and shows each check as passed or failed.

| Client problem | What the card does | What must hold |
|---|---|---|
| Flash surge | 200 partners each book a pallet at once, with 10 slots left | Exactly 10 are booked and 190 get a clear refusal |
| Retry storm | The same booking arrives 100 times at once | One shipment, and 100 identical confirmations |
| Alert flood | A failed truck sends 100 alerts, half of them duplicates | One incident, with safe plans ready |
| Conflicting dispatchers | 20 managers approve competing plans in the same second | One wins, 19 are refused, and all 20 are in the audit trail |

Then try a rescue by hand. If the app has been running for a few hours, click *Reset demo data* first: the trucks and
deadlines are set relative to the time of seeding.

1. On **Fleet**, choose *Report problem → Breakdown* for TRK-201. You land on its incident, with a deadline and safe plans
   for each shipment.
2. Open the same page in a second tab and pick another manager under *Acting as*.
3. Approve in one tab. The other tab updates by itself, and **Audit trail** shows who decided what.

### Console pages

| Page | What it is for |
|---|---|
| Fleet (`/`) | Trucks, routes and free slots per zone; report a breakdown, cooling failure or delay |
| Bookings (`/bookings`) | Shipments, and the trucks their pallets were split across |
| Incidents (`/incidents`) | Cargo at risk, deadlines, ranked rescue plans, approval |
| Audit trail (`/audit`) | Every approval and refusal, with actor, plan and reason |
| Simulator (`/simulator`) | The four scenarios above, and *Reset demo data* |

### Or from the command line

Book 4 frozen pallets, then send the exact same request again, as a retrying ERP would:

```bash
BODY='{"reference":"ERP-1","customerName":"Bay Fresh Exports","cargoType":"SEAFOOD","zone":"FROZEN",
       "pallets":4,"originHubCode":"DHK","destinationHubCode":"SYL","spoilageAt":'$(( ($(date +%s) + 86400) * 1000 ))'}'

curl -i -X POST http://localhost:3000/api/1.0.0/shipments \
  -H 'content-type: application/json' -H 'Idempotency-Key: demo-1' -d "$BODY"
# Run it again: the same 201 and body come back, with the header  Idempotency-Replayed: true
```

## How each client problem is solved

### 1. No overselling, no half-booked shipments

A booking is one Postgres transaction. It locks the route's pallet slots in a fixed order, finds space on one truck or
splits the shipment over several, and commits everything or nothing. If a bug ever got past the lock, a
`CHECK (booked <= capacity)` constraint would still refuse the write.

### 2. Retries book once

`POST /shipments` requires an `Idempotency-Key`. The key is claimed **inside** the booking transaction, so a key and its
booking cannot exist without each other. Simultaneous copies wait, then receive the original response with
`Idempotency-Replayed: true`. The same key with different content gets a 422. Shipment references are unique too, which
covers partners that send a new key with every retry. Alerts are recorded once per `eventId`.

### 3. Fast triage, with AI kept inside safe limits

When an alert arrives, plain code finds the cargo at risk and builds rescue plans before the request returns. A plan
exists only if every truck in it is running, has the right temperature zone and enough free slots, reaches the cargo in
time, delivers before it spoils, and does not spoil what it already carries.

After that, a local model (Qwen2.5 1.5B on llama.cpp) may **reorder and explain** those plans. It can never add a plan or
change one. A reply that is late, malformed, or names an unknown plan is dropped, and the rules' order stays. The console
labels each plan as ranked by AI or by rules, and always shows the computed facts beside the AI's comment.

Each incident page shows the measured time from the first alert to safe plans, and to approval: the client's
"sub-minute disruption recovery" goal, made visible.

### 4. One dispatch, and a complete record

The first valid approval wins. Everyone else gets a 409 that names the winner. Capacity, truck status and deadlines are
checked again under lock at that moment. If a plan is no longer safe, nothing moves and new plans are made. Choosing a
plan other than the recommended one requires a reason. Refusals are audited as well, and a database trigger blocks edits
and deletions in the audit table.

## Brief requirements, and where they are met

| The brief asks for | Where |
|---|---|
| TypeScript on frontend and backend | `backend/` (NestJS), `frontend/` (React and Vite) |
| One Docker command, no manual setup | `docker-compose.yml`. Migrations run on start (`backend/src/migrations`); demo data is seeded when the database is empty (`backend/src/seeder`) |
| Atomic split booking with rollback, no overselling | `backend/src/modules/shipment`, tested in `backend/test/booking.int-spec.ts` |
| Idempotent bookings and alerts | `backend/src/modules/idempotency`, `backend/src/modules/incident` |
| Disruption triage with a local AI planner, no paid key | `backend/src/modules/rescue`, and the `ai` service in `docker-compose.yml` |
| Safe concurrent approvals and a trustworthy audit trail | `backend/src/modules/rescue`, `backend/src/modules/audit`, tested in `backend/test/approval.int-spec.ts` |
| An operations console to test and visualise the scenarios | `frontend/src/pages` |
| No login, signup, JWT or RBAC | None built, as asked |
| README with the command at the top, and the agent named | This file |
| `git-log.md` with the original agent log | [`git-log.md`](git-log.md) |

## Architecture

```mermaid
flowchart LR
  P[Partners and truck sensors] --> B
  C[React console] -- "HTTP and live updates" --> N[nginx]
  N --> B[NestJS API]
  B -- "locks, constraints, transactions" --> D[(Postgres)]
  B -- "cached reads" --> R[(Redis)]
  B -. "ranks safe plans, optional" .-> A[Local AI model]
```

| Service | Built from | Role |
|---|---|---|
| `frontend` | `frontend/Dockerfile` (nginx) | Serves the console on port 3000 and proxies `/api` and `/socket.io` to the backend |
| `backend` | `backend/Dockerfile` (Node 22) | REST API and Socket.IO on port 7080; migrates and seeds on start |
| `postgres` | `postgres:18-alpine` | Source of truth: locks, constraints, audit trigger |
| `redis` | `redis:8-alpine` | Read cache only; the app works without it, only slower |
| `ai` | `llama.cpp` server | Local model that reorders and explains plans already proven safe |

**Stack:** NestJS 11, TypeORM, Socket.IO, Postgres 18, Redis 8 · React 19, Vite, Ant Design, React Query · TypeScript 5.8.

## API at a glance

All routes are under `/api/1.0.0`, on port 7080 directly or through the console on port 3000. Full schemas and examples
are in Swagger at http://localhost:7080/api-docs.

| Method and path | Purpose |
|---|---|
| `GET /hubs`, `GET /trucks`, `GET /overview` | Hubs, the fleet with free slots per zone, dashboard figures |
| `GET /shipments`, `POST /shipments` | List bookings; book pallets (needs an `Idempotency-Key` header) |
| `POST /alerts` | A truck or partner alert: `BREAKDOWN`, `TEMPERATURE` or `TRAFFIC_DELAY` |
| `GET /incidents`, `GET /incidents/:id` | Incidents, with their rescue cases and ranked plans |
| `POST /rescue-cases/:id/approve` | Approve a plan: `planId`, `version`, `actor`, and `reason` when it is not rank 1 |
| `POST /rescue-cases/:id/replan` | Build fresh plans for a case |
| `GET /audit-logs` | The audit trail |
| `POST /simulations/{surge,retry-storm,alert-storm,dispatcher-conflict}` | Run a scenario and return its checks |
| `POST /simulations/reset` | Wipe and reseed the demo data |
| `GET /health` (no prefix) | Health check |

## Project layout

```
backend/
  src/modules/      one module per domain: shipment, idempotency, truck, hub, incident,
                    rescue, audit, simulation, cache, socket, health
  src/migrations/   the database schema, with its constraints and the audit trigger
  src/seeder/       demo hubs, trucks and shipments
  src/constants/    rescue.constant.ts holds the tunable deadlines, speeds and limits
  test/             integration tests against a real Postgres
frontend/
  src/pages/        fleet, bookings, incidents, audit, simulator
  nginx.conf        serves the build and proxies the API and live updates
docs/superpowers/   the design spec and implementation plan written before coding
.github/workflows/  CI: lint, unit and integration tests, and an end-to-end Docker run
```

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| Postgres locks decide; Redis only speeds up reads | One source of truth. If Redis stops, everything still works, only slower | Bookings for one route and zone are handled one after another |
| No booking queue | Partners get a clear yes or no in the same request, so they have less reason to retry | A very large surge waits on database locks |
| Rules build every plan; AI may only reorder and explain | Medical cargo needs guaranteed capacity and temperature, not a model's guess | Rankings are only as good as a small local model |
| Live updates say what changed, and the console refetches | A missed or repeated event cannot leave a wrong screen | A few extra reads |
| One failed cooling zone counts as the whole truck failing | Safer for medical cargo | May move cargo that was still fine |
| Deadline, speed and distance limits are constants in `rescue.constant.ts` | They are easy to find and tune | They are assumptions, and need the client's real figures |

## Known limits

- One API instance. Live updates, the AI queue and the simulator lock are held in memory.
- A delay that clears up does not close the rescue it opened. A manager still has to decide it.
- Travel time uses straight-line distance and a fixed speed, not live traffic.
- There is no login, as the brief asks. *Acting as* only sets the name on the audit entry.
- *Reset demo data* and the simulator clear all data, including the audit trail. They exist for this demo only.

## Tests and CI

The integration tests run against a real Postgres. `npm run db:test:start` starts a throwaway one on port 5544, without
Docker. It needs `initdb` and `pg_ctl` on your PATH, or their folder in `PG_BIN`.

```bash
cd backend && npm ci
npm test                                                          # unit tests
npm run db:test:start && npm run test:int; npm run db:test:stop   # integration tests
```

The CI workflow (`.github/workflows/ci.yml`) lints and tests both apps. It then runs the Docker command above on a clean
machine, runs all four scenarios through the console's port with every check required to pass, and waits for the AI model
to rank a real rescue.

## Stopping, resetting and troubleshooting

```bash
docker compose down        # stop; keeps the data and the downloaded model
docker compose down -v     # stop and delete the data and the model; the next start reseeds and downloads again
```

| Symptom | What to do |
|---|---|
| `port is already allocated` | Free port 3000 or 7080, or change the left side of `ports:` in `docker-compose.yml` |
| Plans say *ranked by rules* | Normal while the model downloads. Follow it with `docker compose logs -f ai` |
| Deadlines have passed, or trucks have arrived | The demo data is relative to the time of seeding: click *Reset demo data* on **Simulator** |
| A booking is refused for lack of space | The simulator may have filled that route: click *Reset demo data* |
