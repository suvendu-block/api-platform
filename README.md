# API Platform — API Gateway & Developer Platform

[![Runtime](https://img.shields.io/badge/runtime-Bun%201.4.5-black)](https://bun.sh)
[![Language](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org)
[![Framework](https://img.shields.io/badge/Express-5.x-259dff)](https://expressjs.com)
[![Database](https://img.shields.io/badge/PostgreSQL-raw%20SQL%20(pg)-336791)](https://www.postgresql.org)
[![Tests](https://img.shields.io/badge/Playwright-117%20passing-brightgreen)](#testing)

A production-grade **API gateway and developer platform** (inspired by Kong and RapidAPI), built as a TypeScript/Bun monorepo. Developers register APIs, mint scoped API keys, subscribe to plans with enforced quotas, receive HMAC-signed webhooks, and monitor usage — while operators get a resilient gateway data plane, an asynchronous event backbone, and full observability.

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Design Decisions](#design-decisions)
- [Request Lifecycle](#request-lifecycle)
- [Repository Structure](#repository-structure)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Services & Ports](#services--ports)
- [API Overview](#api-overview)
- [Security Model](#security-model)
- [Reliability](#reliability)
- [Observability](#observability)
- [Testing](#testing)
- [Deployment](#deployment)
- [Production Checklist](#production-checklist)
- [Known Boundaries](#known-boundaries)
- [Documentation](#documentation)

---

## Features

| Phase | Capability |
|---|---|
| **Foundation** | User registration/login, Argon2id password hashing, short-lived JWT access tokens, rotating refresh tokens, central validation + error handling |
| **Tenancy** | Organizations with Owner/Admin/Developer/Viewer RBAC, membership, settings, audit trail |
| **API Management** | Register APIs, endpoints, versions, publish/unpublish, public catalog, health status |
| **API Keys** | Secure generation, hashed storage, scopes, expiry, revocation/rotation, IP allowlisting, env separation |
| **Gateway (8080)** | Dynamic route registry, path/host/method routing, header transformation, upstream proxying |
| **Rate Limiting & Cache** | Fixed-window, token-bucket and sliding-window limiters on Redis; per-IP/key/org/endpoint limits; Redis response cache with invalidation |
| **Analytics** | Per-request usage capture, p50/p95/p99 latency, bandwidth, status codes, grouped usage, daily summaries |
| **Events** | PostgreSQL transactional outbox, idempotent consumers (analytics, webhooks, notifications), retries, dead-letter queue, scheduled jobs with run history |
| **Webhooks & Notifications** | HMAC-signed deliveries (canonical payload), exponential backoff, delivery history, manual retry, in-app + email-channel notifications |
| **Billing** | Seeded free/pro/team plans, monthly quotas enforced by a guard, usage-based overage invoicing, mock payment provider, HMAC payment webhooks |
| **Developer Portal** | Dashboard, API catalog, API-key and subscription views, interactive playground, docs, onboarding/changelog |
| **Resilience & Tracing** | Circuit breakers, controlled retries, `x-request-id` correlation, W3C `traceparent` propagation, internal-service auth, tenant isolation, graceful shutdown |
| **Observability & Infra** | Prometheus `/metrics`, Pino structured logs with secret redaction, Grafana dashboard, Docker/Kubernetes/Terraform, k6 load tests, GitHub Actions CI |

---

## Architecture

The system is split into a **modular-monolith control plane** (management APIs, auth, billing, analytics) and a **separate gateway data plane** (hot-path proxying), connected by shared infrastructure and an asynchronous event backbone.

```mermaid
flowchart LR
    Client[API Clients<br/>developers &amp; consumers]
    Portal[Developer Portal<br/>:5173 or /portal]

    subgraph DataPlane[Data plane]
        GW[API Gateway :8080<br/>dynamic routing · API-key auth<br/>circuit breaker · 10s timeout]
    end

    subgraph ControlPlane[Control plane :5000]
        CP[Express app<br/>auth · orgs · APIs · keys · analytics<br/>events · webhooks · billing · metrics]
    end

    subgraph Async[Asynchronous processing]
        W[Worker<br/>outbox processor · aggregation<br/>webhook delivery · invoicing]
    end

    PG[(PostgreSQL<br/>system of record + outbox)]
    RD[(Redis<br/>rate limits · response cache)]
    UP[Upstream APIs<br/>proxied by gateway]
    HOOKS[Webhook receivers]
    PROM[Prometheus / Grafana]

    Client -->|proxied requests| GW
    GW -->|fetch upstream| UP
    Client -->|REST + JWT| CP
    Portal -->|REST API| CP
    CP --> PG
    CP --> RD
    W --> PG
    W --> CP
    CP -->|signed POST + retries| HOOKS
    CP -->|/metrics scrape| PROM
    GW -.->|x-request-id / traceparent| UP
```

### How the pieces fit

- **Gateway (`apps/gateway`)** — lightweight reverse proxy with an in-memory route registry (`registerRoute` / `unregisterRoute`). It authenticates API keys, forwards correlation/trace headers, enforces a per-host circuit breaker, and times out slow upstreams.
- **Control plane (`server.ts` + `apps/control-plane`)** — owns all business domains. Every module follows the same layering: `*.model.ts` → `*.repository.ts` (raw SQL) → `*.service.ts` (business rules) → `*.validators.ts` (Zod) → `*.controller.ts` → `*.routes.ts`.
- **Worker (`apps/worker`)** — drains the event outbox, runs rollups, delivers webhooks through the event pipeline, and generates invoices on a schedule. The same processing is also triggerable over HTTP (`POST /events/process`, `/internal/jobs/*`) for testability and operations.
- **Developer portal (`apps/developer-portal`)** — dependency-free static app (HTML/CSS/JS) served by the control plane at `/portal`, or standalone on port 5173.

## Design Decisions

| Decision | Rationale |
|---|---|
| **Modular monolith control plane, separate gateway** | Management traffic is low-volume and rich in business rules; proxy traffic is high-volume and must stay lean and independently scalable. |
| **PostgreSQL transactional outbox instead of a mandatory broker** | Events are written in the same transaction as business changes — no dual-write problem. Idempotent consumers + DLQ give broker-grade guarantees without extra moving parts in tests. RabbitMQ is available as an optional compose profile for external consumers. |
| **Raw SQL (`pg`), no ORM** | Explicit queries, predictable performance, no hidden magic. Schema is fully versioned in `database/schema.sql`. |
| **Redis is fail-open** | Rate limiting/cache degrade gracefully: if Redis is unavailable the API stays up (limits are skipped in `NODE_ENV=test` and on Redis errors). Redis `error` events are handled so they can never crash the process. |
| **Usage is measured server-side** | `usage_records` are written by middleware on response finish — never trusted from clients — and billing/analytics are derived from them. Tracking is fire-and-forget and exception-proof. |
| **Mock payment & email providers behind service boundaries** | Billing/webhook/notification flows are fully exercised end-to-end (HMAC, idempotency, retries) with swappable provider implementations. |

## Request Lifecycle

**Management API request (control plane):**

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Express middleware stack
    participant H as Controller → Service → Repository
    participant DB as PostgreSQL

    C->>M: HTTP + Authorization / x-api-key
    M->>M: helmet · cors · correlation/tracing<br/>(x-request-id, traceparent)
    M->>M: authenticate · authorize (RBAC)
    M->>M: quota guard (billing plans)
    M->>M: rate limit · response cache (GET)
    M->>H: validated input (Zod, strict)
    H->>DB: raw SQL in repository layer
    DB-->>H: rows
    H-->>M: { success, message, data }
    M-->>C: JSON response
    M->>DB: async audit log + usage record (fire-and-forget)
```

**Gateway proxy request (data plane):**

```mermaid
sequenceDiagram
    participant C as Client
    participant G as Gateway :8080
    participant U as Upstream API

    C->>G: Request with API key
    G->>G: Match route (path / host / method)
    alt No route registered
        G-->>C: 404 { success:false, message:"No matching route found" }
    else Route matched
        G->>G: Validate API key<br/>circuit breaker check (per upstream host)
        G->>U: Forward method, headers, correlation/traceparent (10s timeout)
        alt Upstream 2xx–5xx
            U-->>G: Response
            G-->>C: Status, headers and body passed through
        else Timeout / network error
            G-->>C: 502 Bad gateway
        else Breaker open
            G-->>C: 503 temporarily unavailable
        end
    end
```

**Event flow (outbox):** business code calls `publishEvent()` (optionally inside its own DB transaction via a pg client) → row lands in `events` → the worker (or `POST /events/process`) runs each consumer (analytics, webhooks, notifications) → success is recorded in `processed_events` (idempotency) and `event_deliveries` → exhausted events move to `dead_letter` for inspection/requeue.

---

## Repository Structure

```
api-platform/
├── server.ts                       # Control plane entry point (:5000)
├── apps/
│   ├── control-plane/src/
│   │   ├── modules/                # user, organization, api, api-keys, api-health,
│   │   │                           # audit-logs, analytics, events, webhooks,
│   │   │                           # notifications, billing, metrics
│   │   ├── middleware/             # auth, RBAC, rate limiting, cache, audit,
│   │   │                           # usage tracking, correlation/tracing, quota guard
│   │   └── routes/                 # Express routers per domain
│   ├── gateway/src/index.ts        # Data-plane reverse proxy (:8080)
│   ├── worker/src/index.ts         # Outbox/aggregation/webhook/billing jobs
│   └── developer-portal/
│       ├── src/index.ts            # Standalone portal server (:5173)
│       └── public/                 # Dashboard, playground, docs (static)
├── packages/
│   ├── shared/src/                 # AppError, JWT/password utils, env validation,
│   │                               # retry + circuit-breaker utilities, constants
│   ├── database/src/connection.ts  # pg pool
│   ├── redis/src/connection.ts     # ioredis client (fail-open)
│   └── logger/src/logger.ts        # Pino logger with secret redaction
├── database/schema.sql             # Full schema + seeded subscription plans
├── infrastructure/
│   ├── docker/                     # Dockerfile + full-stack docker-compose.yml
│   ├── grafana/                    # Prometheus scrape config + dashboard JSON
│   ├── k8s/                        # Kubernetes manifests (kustomize)
│   ├── terraform/                  # AWS scaffold (ECR, logs, artifacts bucket)
│   └── ci/                         # Legacy CI manifest (see .github/workflows)
├── scripts/load-test.js            # k6 load test
├── test/                           # Playwright integration suites (117 tests)
├── docs/all.md                     # Roadmap & API reference
├── .github/workflows/ci.yml        # CI: typecheck + full test suite
└── docker-compose.yml              # Local authenticated Redis only
```

Domain modules are strictly layered — **model → repository → service → validators → controller → routes** — so business rules never leak into SQL or HTTP concerns.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime / language | Bun 1.4.5, TypeScript (strict) |
| HTTP | Express 5, helmet, cors, pino-http |
| Database | PostgreSQL 15 via `pg` (raw SQL, no ORM) |
| Cache / limits | Redis 7 via `ioredis` |
| AuthN/Z | JWT (access + rotating refresh), Argon2id (`@node-rs/argon2`), RBAC |
| Validation | Zod (strict object schemas) |
| Events | PostgreSQL transactional outbox; RabbitMQ optional (compose profile) |
| Logging / metrics | Pino (redacted), Prometheus + Grafana |
| Testing | Playwright (API integration), k6 (load) |
| Containers / deploy | Docker, Kubernetes, Terraform (scaffold), GitHub Actions |

---

## Quick Start

### Prerequisites

- [Bun](https://bun.sh) ≥ 1.4
- PostgreSQL 15+
- Redis 7+ (optional locally — the app runs without it, limits/cache degrade gracefully)
- Docker + Docker Compose (for the containerized path)

### Option A — Full stack with Docker (recommended)

```bash
git clone <your-repo-url> api-platform
cd api-platform

# Core services: Postgres, Redis, control plane, gateway, worker, portal
docker compose -f infrastructure/docker/docker-compose.yml up --build

# Optional extras
docker compose -f infrastructure/docker/docker-compose.yml --profile messaging up -d     # RabbitMQ
docker compose -f infrastructure/docker/docker-compose.yml --profile observability up -d # Prometheus + Grafana
```

> Before first start, review the environment values in `infrastructure/docker/docker-compose.yml` — replace every placeholder secret.

Then open:

- Developer portal: http://localhost:5173 (standalone) or http://localhost:5000/portal
- Control plane health: http://localhost:5000/health
- Gateway: http://localhost:8080
- Grafana (observability profile): http://localhost:3001

Apply the database schema once Postgres is ready (also required for Option B):

```bash
psql "postgresql://postgres:postgres@localhost:5432/api_platform" -f database/schema.sql
```

### Option B — Local development

```bash
bun install

# 1. Start infrastructure (Postgres + Redis) — either the full compose stack
#    (services postgres/redis) or just Redis via the root compose file:
#    docker compose up -d        # authenticated Redis on 127.0.0.1:6379

# 2. Create your env file (see Environment Variables) and apply the schema:
psql "$DATABASE_URL" -f database/schema.sql

# 3. Run the services (separate terminals)
bun run dev                                                  # control plane :5000 (watch mode)
bun run apps/gateway/src/index.ts                            # gateway :8080
bun run apps/worker/src/index.ts                             # background worker
bun run apps/developer-portal/src/index.ts                   # portal :5173 (optional; also at /portal)
```

Verify everything is up:

```bash
curl http://localhost:5000/health
curl http://localhost:5000/metrics
curl http://localhost:5000/portal/
```

---

## Environment Variables

Configuration is validated at startup with Zod (`packages/shared/src/config/env.ts`) — the process **fails fast** on missing or malformed values. Copy `.env.example` to `.env` and replace every placeholder.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | ✅ | Access-token signing secret (min 32 chars) |
| `JWT_REFRESH_SECRET` | ✅ | Refresh-token signing secret (min 32 chars) |
| `CLIENT_URL` | ✅ | Allowed frontend origin / portal URL |
| `REDIS_PASSWORD` | ✅ | Redis password (min 32 chars; validated even when Redis is unreachable) |
| `REDIS_URL` | optional | Defaults to `redis://localhost:6379`; include credentials for authenticated Redis |
| `PORT` | optional | Control plane port (default `5000`) |
| `GATEWAY_PORT` | optional | Gateway port (default `8080`) |
| `PORTAL_PORT` | optional | Standalone portal port (default `5173`) |
| `CONTROL_PLANE_URL` | optional | Portal → control-plane base URL (default `http://localhost:5000`) |
| `NODE_ENV` | optional | `development` \| `test` \| `production` — in `test`, rate limits and cache are bypassed |
| `LOG_LEVEL` | optional | Pino log level (default `info`) |
| `INTERNAL_SERVICE_SECRET` | optional | Shared secret for `/internal/*` (`x-internal-secret` header) |
| `BILLING_WEBHOOK_SECRET` | optional | HMAC secret for payment-provider webhooks (`x-billing-signature`) |

---

## Services & Ports

| Service | Entry point | Port | Purpose |
|---|---|---|---|
| Control plane | `server.ts` | 5000 | Management APIs, portal hosting, metrics |
| Gateway | `apps/gateway/src/index.ts` | 8080 | Dynamic reverse proxy for registered APIs |
| Worker | `apps/worker/src/index.ts` | — | Outbox processing, aggregation, invoicing schedules |
| Developer portal | `apps/developer-portal/src/index.ts` | 5173 | Dashboard/playground (or hosted at `/portal`) |
| PostgreSQL | compose service | 5432 | System of record, outbox, usage records |
| Redis | compose service | 6379 | Rate limiting, response cache |
| RabbitMQ *(optional)* | `--profile messaging` | 5672 / 15672 | External event consumers |
| Prometheus / Grafana *(optional)* | `--profile observability` | 9090 / 3001 | Metrics scraping & dashboards |

---

## API Overview

Full route reference: [`docs/all.md`](docs/all.md#api-routes). Highlights:

| Area | Base path | Notes |
|---|---|---|
| Users & sessions | `/users` | Register, login, refresh rotation, logout, profile, password |
| Organizations | `/organizations` | CRUD, members, settings; tenant boundary for everything |
| APIs | `/apis` | Register, versions, endpoints, publish/unpublish, public catalog (`GET /apis/published`) |
| API keys | `/api-keys` | Create (plaintext shown once), list, revoke, rotate |
| Analytics | `/analytics` | Overview, grouped usage, latency percentiles, bandwidth, history, summaries |
| Events | `/events` | Publish, list, process, retry, stats, scheduled-job history |
| Webhooks | `/webhooks` | CRUD, signed test deliveries, delivery history + retry |
| Notifications | `/notifications` | List/unread/read, email-channel notifications |
| Billing | `/billing` | Plans, subscriptions, invoices, mock pay, provider webhook |
| Metrics | `/metrics` | Prometheus text (public) or `?format=json` |
| Internal | `/internal/*` | Health + job triggers; requires `x-internal-secret` |
| Portal | `/portal` | Developer dashboard, playground, docs, onboarding |

Every management endpoint returns the standard envelope — errors carry `success`, `message` and structured details:

```json
{ "success": true,  "message": "…", "data": { } }
{ "success": false, "message": "…", "errors": [ ] }
```

### Minimal end-to-end example

```bash
API=http://localhost:5000

# 1) Register and log in
curl -s -X POST $API/users/register -H 'content-type: application/json' \
  -d '{"name":"Ada","email":"ada@example.com","password":"password123"}'
TOKEN=$(curl -s -X POST $API/users/login -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","password":"password123"}' | jq -r .data.tokens.accessToken)

# 2) Create an organization, then subscribe it to a plan
ORG=$(curl -s -X POST $API/organizations -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"name":"Acme","slug":"acme"}' | jq -r .data.id)
curl -s -X POST $API/billing/subscriptions -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d "{\"organization_id\":\"$ORG\",\"plan_code\":\"pro\"}"

# 3) Check usage analytics for the organization
curl -s "$API/analytics/overview?organization_id=$ORG" -H "authorization: Bearer $TOKEN"
```

Responses always include `x-request-id` and `x-trace-id` headers for correlation.

---

## Security Model

- **Passwords:** Argon2id hashing (`@node-rs/argon2`); refresh tokens rotate on every use and are stored hashed server-side.
- **Tenancy:** every domain object is scoped to a user and/or organization; cross-tenant reads return `404`/`403` and are covered by isolation tests.
- **API keys:** generated with cryptographic randomness, stored hashed, shown in plaintext only once; scoped, expiring, revocable, and IP-allowlistable.
- **Webhooks & billing callbacks:** HMAC-SHA256 signatures (`x-webhook-signature`, `x-billing-signature`) verified with timing-safe comparison; billing webhooks require the raw request body.
- **Internal endpoints:** `/internal/*` requires `x-internal-secret`, compared in constant time.
- **Platform hardening:** helmet headers, CORS allow-list via `CLIENT_URL`, strict Zod validation on every input, and Pino redaction of secrets/keys/tokens in logs.
- **Abuse controls:** layered rate limiting (IP, API key, organization, endpoint) and billing quota guards returning `429` with `retry-after`.

## Reliability

- **Circuit breakers** per upstream host (gateway and webhook delivery): closed → open after repeated failures → half-open probe after cooldown (`503` while open, `502` on timeout/network error).
- **Retries:** exponential backoff with optional jitter for webhook attempts and event consumers; exhausted events land in the dead-letter state (`status = dead_letter`) and can be inspected and requeued.
- **Timeouts:** 10s gateway→upstream, 5s webhook delivery.
- **Idempotency everywhere it matters:** `event_key` uniques for producers, `processed_events` per consumer, `(subscription_id, period)` invoice upserts, `(provider, provider_event_id)` payment events.
- **Graceful shutdown:** SIGTERM/SIGINT drain HTTP, then close Redis and Postgres pools in order.
- **Fail-open infrastructure:** Redis outages disable limiting/caching instead of taking the API down; usage/audit writers never throw into the request path.
- **Quota guard:** once an organization's plan quota for the current period is exhausted, `/apis` returns `429` with quota details.

## Observability

- **Logs:** structured Pino logs (request IDs attached), with automatic redaction of `authorization`, API keys, internal/billing secrets, webhook secrets and password fields.
- **Audit trail:** authenticated mutations are written to `audit_logs` asynchronously.
- **Usage analytics:** every non-skipped request lands in `usage_records` (user, org, API key, API, endpoint, status, latency, bytes), powering `/analytics/*` and billing.
- **Metrics:** `GET /metrics` exposes Prometheus gauges — request totals by status class, average latency, outbox pending/dead-letter counts, webhook delivery outcomes, subscription states, circuit-breaker states, DB reachability. Grafana dashboard ships in `infrastructure/grafana/`.
- **Tracing:** inbound W3C `traceparent` is honored and propagated (gateway → upstream, control plane → webhooks); `x-request-id` is generated when absent and echoed on every response.

---

## Testing

Integration tests live in `test/` and run against a live control plane (plus the gateway for Phase 5/6 suites). **117 tests, all passing.**

| Suite | Coverage |
|---|---|
| `user.test.ts`, `organization.test.ts` | Accounts, sessions, org CRUD, auth guards |
| `api.test.ts`, `api-keys.test.ts` | API management, versions/endpoints, key lifecycle |
| `gateway.test.ts` | Proxying, routing, header forwarding, 404s |
| `rate-limiting.test.ts` | Limiter headers, 429s, cache HIT/MISS semantics |
| `analytics.test.ts` | Grouped usage, percentiles, bandwidth, summaries |
| `events.test.ts` | Outbox idempotency, processing, DLQ + requeue, scheduled jobs |
| `webhooks-notifications.test.ts` | HMAC verification against a real receiver, retries, tenant isolation |
| `billing.test.ts` | Plans, upserts, quota guard, invoicing, signed payment webhook |
| `portal-resilience-metrics.test.ts` | Portal assets, correlation/tracing, internal auth, `/metrics` |

```bash
# Terminal 1 — start the control plane in test mode (limits/cache bypassed)
# PowerShell:  $env:NODE_ENV="test"; bun run dev
# bash/zsh:    NODE_ENV=test bun run dev
bun run apps/gateway/src/index.ts        # optional: enables gateway suites

# Terminal 2 — run the full suite
bun x playwright test --workers=1

# Typecheck (also runs in CI)
bun run typecheck
```

**Load testing** (k6):

```bash
k6 run scripts/load-test.js            # BASE_URL env var supported, thresholds on p95/errors
```

---

## Deployment

| Target | How |
|---|---|
| **Docker Compose** | `docker compose -f infrastructure/docker/docker-compose.yml up --build` — all services from one image (`infrastructure/docker/Dockerfile`) with per-service entrypoints; optional RabbitMQ (`messaging`) and Prometheus/Grafana (`observability`) profiles |
| **Kubernetes** | Customise secrets in `infrastructure/k8s/configmap.yaml` (or inject via your secret manager), then `kubectl apply -k infrastructure/k8s/` — Deployments, Services, HPA and Ingress for control plane, gateway, worker and portal |
| **Terraform (AWS scaffold)** | `infrastructure/terraform/` provisions the ECR repository, CloudWatch log group and artifacts bucket; extend with EKS/ECS + RDS/ElastiCache modules for your environment |
| **CI/CD** | `.github/workflows/ci.yml` — Postgres/Redis service containers, `bun install`, typecheck, Playwright install, live server boot, full suite on every push/PR to `main` |

---

## Production Checklist

- [ ] Replace **all** placeholder secrets; keep JWT/internal/billing secrets ≥ 32 chars and in a real secret manager
- [ ] Put the gateway and control plane behind TLS (Ingress + cert-manager); never expose `/internal/*` publicly without network restrictions
- [ ] Use managed PostgreSQL/Redis with backups, connection limits tuned, and `pg_stat` monitoring
- [ ] Swap the mock payment provider for a real PSP and the simulated email channel for an SMTP/SES sender
- [ ] Alert on `api_platform_events_dead_letter > 0`, pending-event growth, circuit-breaker-open and 5xx rate
- [ ] Run the worker as a supervised service (and scale it independently of the control plane)
- [ ] Review rate-limit and quota values per plan before onboarding tenants
- [ ] Keep `NODE_ENV=production`; never run production with `NODE_ENV=test`

## Known Boundaries

- **Payments & email are simulated** behind their service interfaces (full HMAC/idempotency flows are implemented and tested; real providers are drop-in replacements).
- **RabbitMQ is optional.** The database outbox is the source of truth; the broker profile exists for external consumers.
- **AWS/Kubernetes/Terraform artifacts are scaffolds** — manifests and modules are provided, cloud resources are not provisioned by this repo.
- **Gateway routing is in-memory per process** — routes are registered programmatically (`registerRoute`), suited to the current single-image deployment model.

---

## Documentation

- [`docs/all.md`](docs/all.md) — full development roadmap (Phases 1–13), API route reference, development rules
- [`database/schema.sql`](database/schema.sql) — canonical schema (users, orgs, APIs, keys, usage, events, webhooks, billing…)
- [`infrastructure/grafana/dashboards/api-platform.json`](infrastructure/grafana/dashboards/api-platform.json) — Grafana dashboard definition
- [`scripts/load-test.js`](scripts/load-test.js) — k6 load scenario with SLO thresholds

---

*Bun init template replaced — this README is the project entry point. For feature-by-feature checklists and the complete API surface, see `docs/all.md`.*
