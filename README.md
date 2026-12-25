# ColdLane: cold-chain booking and emergency rescue

```bash
docker compose up --build
```

That is the only step: no `.env`, no API key. It builds both apps, migrates and seeds the database, and starts everything.

| | |
|---|---|
| Operations console | http://localhost:3000 |
| API documentation (Swagger) | http://localhost:7080/api-docs |

Ports 3000 and 7080 must be free. The first start also downloads a small AI model (about 1.1 GB) in the background.
You can use everything meanwhile: rescue plans are ranked by rules until the model is ready.

**AI agent used to build this:** Claude Code (Anthropic). The original log is in [`git-log.md`](git-log.md).

## See it work in two minutes

Open **Simulator** and run the four cards. Each one sends real HTTP requests to the API, then checks the database.

| Client problem | What the card does | What must hold |
|---|---|---|
| Flash surge | 200 partners each book a pallet at once, with 10 slots left | Exactly 10 are booked and 190 get a clear refusal |
| Retry storm | The same booking arrives 100 times at once | One shipment, and 100 identical confirmations |
| Alert flood | A failed truck sends 100 alerts, half of them duplicates | One incident, with safe plans ready |
| Conflicting dispatchers | 20 managers approve competing plans in the same second | One wins, 19 are refused, and all 20 are in the audit trail |

Then try a rescue by hand. If the app has been running for a few hours, click *Reset demo data* first: the trucks and deadlines
are set relative to the time of seeding.

1. On **Fleet**, choose *Report problem → Breakdown* for TRK-201. You land on its incident, with a deadline and safe plans for each shipment.
2. Open the same page in a second tab and pick another manager under *Acting as*.
3. Approve in one tab. The other updates by itself, and **Audit trail** shows who decided what.

## How each problem is solved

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
exists only if every truck in it is running, has the right temperature zone and enough free slots, reaches the cargo in time,
delivers before it spoils, and does not spoil what it already carries.

After that, a local model (Qwen2.5 1.5B on llama.cpp) may **reorder and explain** those plans. It can never add one or
change one. A reply that is late, malformed, or names an unknown plan is dropped, and the rules' order stays. The console
labels each plan as ranked by AI or by rules, and always shows the computed facts beside the AI's comment.

Each incident page shows the measured time from the first alert to safe plans, and to approval.

### 4. One dispatch, and a complete record

The first valid approval wins. Everyone else gets a 409 that names the winner. Capacity, truck status and deadlines are
checked again under lock at that moment. If a plan is no longer safe, nothing moves and new plans are made. Choosing a plan
other than the recommended one requires a reason. Refusals are audited as well, and a database trigger blocks edits and
deletions in the audit table.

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

- `backend/`: NestJS 11, TypeORM, Socket.IO, one module per domain
- `frontend/`: React 19, Vite, Ant Design, React Query

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| Postgres locks decide; Redis only speeds up reads | One source of truth. If Redis stops, everything still works, only slower | Bookings for one route and zone are handled one after another |
| No booking queue | Partners get a clear yes or no in the same request, so they have less reason to retry | A very large surge waits on database locks |
| Live updates say what changed, and the console refetches | A missed or repeated event cannot leave a wrong screen | A few extra reads |
| One failed cooling zone counts as the whole truck failing | Safer for medical cargo | May move cargo that was still fine |
| Deadline, speed and distance limits are constants in `rescue.constant.ts` | They are easy to find and tune | They are assumptions, and need the client's real figures |

## Known limits

- One API instance. Live updates, the AI queue and the simulator lock are held in memory.
- A delay that clears up does not close the rescue it opened. A manager still has to decide it.
- Travel time uses straight-line distance and a fixed speed, not live traffic.
- There is no login, as the brief asks. *Acting as* only sets the name on the audit entry.
- *Reset demo data* and the simulator clear all data, including the audit trail. They exist for this demo only.

## Tests

The integration tests run against a real Postgres. `npm run db:test:start` starts a throwaway one on port 5544, without Docker.
It needs `initdb` and `pg_ctl` on your PATH, or their folder in `PG_BIN`.

```bash
cd backend && npm ci
npm test
npm run db:test:start && npm run test:int; npm run db:test:stop
```

The CI workflow also runs the Docker command above on a clean machine, runs all four scenarios, and waits for the AI model to rank a rescue.
