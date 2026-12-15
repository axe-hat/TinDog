# 🐾 TinDog — a horizontally scalable dating platform for dogs

TinDog started life as the classic **HTML + Bootstrap landing page** from Dr. Angela Yu's
_Complete Web Development Bootcamp_. This repository grows that one static page into a
production-shaped platform: real accounts, a geo-aware swipe deck, atomic matching, realtime chat,
plan quotas that are actually enforced, photo uploads to object storage, background jobs, and an
API that runs as any number of stateless replicas behind a load balancer.

The original page is still here, untouched, in [`legacy/`](./legacy).

---

## ✨ What it does

- **Swipe deck** — draggable cards (mouse, touch, or ← / → keys), filtered by distance, gender and
  age, keyset-paginated so it stays fast at any table size and prefetches the next page before the
  deck runs dry.
- **Matching** — a like becomes a match only when it's mutual. Two dogs liking each other at the
  same instant still produce exactly one match (see [Design notes](#-design-notes)).
- **Realtime chat** — messages, new-match notifications and typing indicators over WebSockets, with
  optimistic sends, retry, idempotent delivery, and infinite scroll back through history.
- **Plans that mean something** — the pricing table on the landing page and the quota logic in the
  API come from the same object. Chihuahua (free) gets 5 new matches and 10 messages a day; Labrador
  and Mastiff are unlimited, and Mastiff dogs are listed first in everyone's deck.
- **Profiles** — upload a photo (JPEG / PNG / WebP, verified by magic bytes) or roll a generated
  SVG avatar; share your location (rounded to ~1 km) for "12 km away" distances.
- **Demo dogs** — 12 seeded pups in real cities like you back and reply to messages (via the
  background worker), so a fresh install feels alive.

## 🧱 Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -->|HTTPS + WSS| LB[nginx<br/>load balancer]
  LB --> A1[API replica 1<br/>Express + Socket.IO]
  LB --> A2[API replica N<br/>Express + Socket.IO]
  A1 & A2 --> PG[(PostgreSQL<br/>source of truth)]
  A1 & A2 <-->|rate limits · socket fan-out · job queue| R[(Redis)]
  W[Worker replicas<br/>BullMQ] <--> R
  W --> PG
  A1 & A2 -->|photos| S3[(S3 / MinIO)]
  B -->|photo URLs| S3
```

| Layer | Technology |
|---|---|
| Web | React 19, TypeScript, Vite 8, React Router 8, TanStack Query, Socket.IO client, Bootstrap 5 |
| API | Node 24, Express 5, Socket.IO (Redis adapter), zod, pino, Prometheus metrics, OpenAPI 3.1 |
| Data | PostgreSQL 16 (SQL migrations, keyset pagination), Redis 7 |
| Jobs | BullMQ worker process (demo replies, nightly token cleanup) |
| Storage | S3-compatible object storage (MinIO locally), or local disk for dev |
| Auth | Short-lived JWT access tokens in memory + rotating refresh tokens in httpOnly cookies |
| Ops | Docker multi-stage image, Docker Compose stack with nginx + 2 API replicas, GitHub Actions CI |

### How it scales

- **Stateless API.** Sessions are JWTs; photos live in object storage; nothing is kept in process
  memory that another replica would need. Add replicas with `docker compose up --scale api=4`.
- **Realtime across replicas.** Every socket joins a per-user room. Events are published through
  Redis (Socket.IO Redis adapter + emitter), so a message sent via replica A reaches a socket held
  by replica B, and the worker process can push events too. Clients use the websocket transport
  only, so the load balancer needs no sticky sessions.
- **Limits that hold cluster-wide.** Rate limits are counted in Redis (with an in-memory fallback
  if Redis blips). Plan quotas are counted from indexed Postgres rows, so they're exact no matter
  which replica handles the request.
- **Queries that stay O(page).** The deck and the matches list use keyset cursors on composite
  indexes (no `OFFSET`, no `ORDER BY random()`); the radius filter narrows by an indexed
  bounding box before the exact great-circle check; the matches list is one query with a
  denormalised last-message preview (no N+1).
- **Safe rolling deploys.** Migrations run under a Postgres advisory lock, so any number of replicas
  can boot at once and exactly one applies pending changes. `SIGTERM` drains sockets and in-flight
  requests before closing pools; workers finish active jobs first.
- **Observable.** `/healthz` (liveness), `/readyz` (Postgres + Redis), `/metrics` (Prometheus:
  request latency by route, open sockets, process stats), structured JSON logs with a request id
  that is echoed in `X-Request-Id` and in every error body.

## 📁 Project structure

```
TinDog/
├── apps/
│   ├── api/                    # Express API + Socket.IO + BullMQ worker
│   │   ├── src/
│   │   │   ├── modules/        # auth · dogs · swipes · matches · plans (routes + services)
│   │   │   ├── realtime/       # socket server, Redis publisher
│   │   │   ├── jobs/           # queue + job handlers
│   │   │   ├── db/             # pool, migrations, migrator, seed
│   │   │   ├── middleware/     # auth, rate limits, errors, metrics
│   │   │   ├── storage/        # S3 / local photo storage
│   │   │   ├── server.ts       # API entrypoint
│   │   │   └── worker.ts       # worker entrypoint
│   │   └── test/               # integration tests against real Postgres + Redis
│   └── web/                    # React SPA
│       └── src/{pages,components,hooks,lib,auth}
├── packages/
│   └── shared/                 # zod schemas, DTO types, plan catalogue, socket event types
├── deploy/                     # nginx load balancer config, Postgres init
├── legacy/                     # the original static bootcamp page
├── Dockerfile                  # one image: API (default) or worker
└── docker-compose.yml          # postgres · redis · minio · api×2 · worker · nginx
```

`packages/shared` is the contract between the two apps: the API validates every request with its
zod schemas, the web client validates forms with the same ones, and the Socket.IO event map is
typed on both ends, so a renamed field or event is a compile error rather than a runtime bug.

## 🚀 Running it

**Prerequisites:** Node.js 22.22+ (24 LTS recommended) and Docker.

### Option A — the whole stack in containers

```bash
export JWT_ACCESS_SECRET=$(openssl rand -hex 32)
docker compose up --build
```

Open **http://localhost:8080**. That's nginx load-balancing two API replicas, a worker, Postgres,
Redis and MinIO (console at http://localhost:9001, `minioadmin` / `minioadmin`).

### Option B — local development with hot reload

```bash
npm install
npm run infra:up                          # Postgres, Redis, MinIO in Docker
cp apps/api/.env.example apps/api/.env    # defaults match the compose services
npm run dev                               # API :4300, worker, web :5173
```

Open **http://localhost:5173**. Vite proxies `/api`, `/socket.io` and `/uploads` to the API, so
the browser only ever talks to one origin. Sign up, and the demo dogs will match with you right away.

### Tests

```bash
npm test          # API integration suite (needs `npm run infra:up`) + web unit tests
npm run typecheck
```

The API tests run against real Postgres and Redis, not mocks. Among other things they cover:
simultaneous mutual likes producing exactly one match, parallel message bursts not overshooting
the daily quota, refresh-token replay revoking the whole session family, failed-login lockout
(and successful logins never locking anyone out), cursor pagination returning every dog exactly
once, radius filtering with real city coordinates, upload type sniffing, and realtime delivery,
including typing events that must not leak to other users. CI runs the same suite on every push.

`npm run smoke --workspace @tindog/api -- http://localhost:4300` checks a running deployment end
to end: health and readiness, the served web app and its security headers, signup, login and
refresh, a WebSocket session, a match with a demo dog, a message answered by the background worker
and delivered over the socket, and unmatch. CI runs it against the built server and worker after
every build.

## 🔌 API

Interactive docs are served by the API at **`/api/docs`** (Swagger UI) and **`/api/openapi.json`**.
The document is generated from the same zod schemas the server validates with.

| Method | Endpoint | |
|---|---|---|
| POST | `/api/auth/signup` · `/login` · `/refresh` · `/logout` | Sessions |
| GET | `/api/auth/me` | Me, my dog, today's usage |
| GET · PUT | `/api/plans` · `/api/plans/current` | Catalogue · switch plan (demo, no payment) |
| GET | `/api/dogs/discover?radiusKm&gender&minAge&maxAge&cursor` | Swipe deck |
| GET · PATCH | `/api/dogs/me` | My dog |
| POST | `/api/dogs/me/photo` · `/api/dogs/me/avatar` | Upload photo · new avatar |
| POST | `/api/swipes` | Like / pass → match |
| GET | `/api/matches?cursor` | Matches, most recent activity first |
| GET · POST | `/api/matches/:id/messages` | Thread (`?before=`) · send (`clientId` for idempotency) |
| DELETE | `/api/matches/:id` | Unmatch |

Errors always look like `{ "error": { "code", "message", "details?", "requestId" } }`.
Realtime: connect to `/socket.io` with `auth: { token }`; server events are `message:new`,
`match:new` and `typing`.

## 🧠 Design notes

**The simultaneous-like race.** If A and B like each other at the same moment, each transaction
checks for the other's like before either has committed, both see nothing, and the match is never
created. The swipe transaction takes a Postgres advisory lock on the ordered pair `(min, max)`, so
the two run one after the other and exactly one of them creates the match. A test fires 15 such
pairs concurrently and asserts exactly one match row each time.

**Quotas without overshoot.** Counting today's messages and then inserting is a check-then-act
race: 16 parallel sends could all see "9 so far". Quota-checked writes take a per-dog advisory
lock first. The test fires 16 sends at once and gets exactly 10 × `201` and 6 × `429`.

**Sessions.** Access tokens live 15 minutes and only in memory, so an XSS bug has nothing
long-lived to steal. Refresh tokens are random, stored only as SHA-256 hashes, sent in an
`httpOnly; SameSite=Strict; Path=/api/auth` cookie, and single-use: every refresh rotates them.
Presenting an already-used token means it was stolen and replayed, so the entire session family
is revoked. Passwords use Node's built-in scrypt, which runs on the libuv thread pool instead of
blocking the event loop the way pure-JS bcrypt does, and unknown emails take the same time as
wrong passwords.

**Idempotent chat.** The client generates a `clientId` for each message. A unique index on
`(sender_id, client_id)` makes retries return the original message instead of sending a duplicate,
and the client uses the same id to swap its optimistic bubble for the confirmed one.

**Privacy.** Distances are rounded to whole kilometres and shared locations are rounded to ~1 km,
so an exact position can't be triangulated from the API.

## 🗺️ What's next

Things a real launch would add, deliberately left out of scope here:

- A payment provider (Stripe Checkout + webhook calling the existing `changePlan` service); today
  plan switching is a clearly labelled demo with no payment.
- Image resizing / thumbnails (e.g. a worker job with `sharp`) and a CDN in front of the bucket.
- PostGIS (or geohash sharding) once the dogs table is large enough that a lat/lng B-tree
  bounding box is no longer selective.
- Push notifications, report/block and moderation, email verification and password reset.
- Read replicas for the discover query; partitioning `messages` by month.

## 🙏 Credits

- Original **TinDog** concept and landing-page design from
  [The Complete Web Development Bootcamp](https://www.udemy.com/course/the-complete-web-development-bootcamp/)
  by Dr. Angela Yu.
- Built with [React](https://react.dev/), [Vite](https://vitejs.dev/), [Express](https://expressjs.com/),
  [Socket.IO](https://socket.io/), [BullMQ](https://docs.bullmq.io/), [PostgreSQL](https://www.postgresql.org/),
  [Redis](https://redis.io/) and [Bootstrap 5](https://getbootstrap.com/).
