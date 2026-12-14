# API Gateway & Developer Platform — Development Roadmap

## Project Overview

Build a production-grade API Gateway and Developer Platform inspired by Kong and RapidAPI. Developers can register APIs, generate API keys, manage access, enforce rate limits, monitor usage, and manage subscriptions.

## Technology Stack

- Language: TypeScript
- Runtime: Node.js (Bun)
- Framework: Express
- Gateway Engine: Custom Node.js HTTP reverse proxy
- Database: PostgreSQL
- ORM: Raw SQL (pg)
- Cache: Redis
- Message Broker: RabbitMQ
- Background Jobs: BullMQ
- Search: OpenSearch
- Authentication: JWT + OAuth 2.0
- Validation: Zod
- Testing: Playwright
- Load Testing: k6
- Containers: Docker
- Orchestration: Kubernetes
- Cloud: AWS
- API Documentation: Swagger/OpenAPI
- CI/CD: GitHub Actions
- Infrastructure as Code: Terraform
- Monitoring: Prometheus + Grafana
- Tracing: OpenTelemetry
- Logging: Pino
- Password Hashing: Argon2id (@node-rs/argon2)

---

## Project Structure (Monorepo)

```
api-platform/
├── apps/
│   ├── control-plane/          # Authentication, users, orgs, API management, API keys
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── user/           # User registration, login, profile, password
│   │   │   │   ├── organization/   # Organization CRUD, settings
│   │   │   │   ├── api/            # API registration, versions, endpoints, docs
│   │   │   │   ├── api-keys/       # API key generation, validation, rotation
│   │   │   │   ├── api-health/     # API health checking
│   │   │   │   ├── audit-logs/     # Audit trail for all API requests
│   │   │   │   ├── analytics/      # Phase 7 usage tracking & analytics
│   │   │   │   ├── events/         # Phase 8 transactional outbox, consumers, scheduled jobs
│   │   │   │   ├── webhooks/       # Phase 9 signed webhook delivery & retries
│   │   │   │   ├── notifications/  # Phase 9 in-app/email notifications
│   │   │   │   ├── billing/        # Phase 10 plans, subscriptions, invoices
│   │   │   │   └── metrics/        # Phase 13 Prometheus metrics snapshot
│   │   │   ├── middleware/         # Auth, RBAC, rate limiting, logging, error handling
│   │   │   ├── routes/             # Express route definitions
│   │   │   └── config/             # App configuration
│   ├── gateway/                  # API Gateway - reverse proxy, route resolution (port 8080)
│   ├── worker/                   # Background jobs - analytics, events, webhooks, billing
│   └── developer-portal/         # Developer dashboard frontend (public/ static assets)
├── packages/
│   ├── shared/                   # Shared utilities (AppError, password, JWT, constants, retry, circuit breaker)
│   ├── database/                 # PostgreSQL connection pool
│   ├── redis/                    # Phase 6 Redis client (rate limits, response cache)
│   └── logger/                   # Pino logger configuration
├── infrastructure/
│   ├── docker/                   # Dockerfiles, docker-compose
│   ├── ci/                       # GitHub Actions workflows
│   ├── k8s/                      # Kubernetes manifests
│   ├── terraform/                # Infrastructure as Code
│   └── grafana/                  # Prometheus scrape config + Grafana dashboard
├── scripts/
│   └── load-test.js              # k6 load test (Phase 13)
├── database/
│   └── schema.sql                # Database schema
├── server.ts                     # Control plane entry point
├── test/                         # Playwright integration tests
├── package.json
├── bun.lock
└── tsconfig.json
```

---

## Phase 1 — Foundation & Authentication

- [x] Initialize TypeScript + ExpressJS project
- [x] Configure PostgreSQL + Prisma
- [x] Create project folder architecture
- [x] Build user registration and login
- [x] Implement JWT access tokens
- [x] Implement refresh token rotation
- [x] Add password hashing with Argon2
- [x] Add authentication guards and middleware
- [x] Implement logout and session management
- [x] Add request validation and centralized error handling

## Phase 2 — Organization & Access Control

- [x] Create organization management
- [x] Add organization member invitations
- [x] Implement multi-tenant architecture
- [x] Create roles: Owner, Admin, Developer, Viewer
- [x] Implement RBAC permissions
- [x] Add organization-level API access
- [x] Implement audit logs
- [x] Add organization settings

## Phase 3 — API Management

- [x] Register a new API
- [x] Create API endpoint configurations
- [x] Configure upstream base URLs
- [x] Configure HTTP methods and paths
- [x] Add API categories and tags
- [x] Implement API publishing and unpublishing
- [x] Implement API versioning
- [x] Import OpenAPI specifications
- [x] Generate API documentation
- [x] Add API health status

## Phase 4 — API Key Management

- [x] Generate API keys securely
- [x] Store hashed API keys
- [x] Validate API keys
- [x] Associate keys with developers and organizations
- [x] Set API key permissions and scopes
- [x] Implement key expiration
- [x] Implement key revocation
- [x] Implement key rotation
- [x] Add IP allowlisting
- [x] Separate development and production keys

## Phase 5 — API Gateway Core

- [x] Build HTTP reverse proxy
- [x] Implement dynamic route resolution
- [x] Forward requests to upstream APIs
- [x] Forward upstream responses to clients
- [x] Implement path-based routing
- [x] Implement host-based routing
- [x] Implement HTTP method matching
- [x] Add request header transformation
- [x] Add response header transformation
- [x] Implement request body size limits
- [x] Implement upstream timeout handling

## Phase 6 — Rate Limiting & Caching

- [x] Implement fixed-window rate limiting
- [x] Implement token bucket algorithm
- [x] Implement sliding-window rate limiting
- [x] Add Redis-based distributed rate limiting
- [x] Add per-API-key limits
- [x] Add per-organization limits
- [x] Add per-endpoint limits
- [x] Implement burst traffic protection
- [x] Implement response caching
- [x] Add cache invalidation

## Phase 7 — Usage Tracking & Analytics

- [x] Capture API request metadata
- [x] Track request counts
- [x] Track response status codes
- [x] Track response latency
- [x] Calculate P50, P95 and P99 latency
- [x] Track bandwidth consumption
- [x] Track usage per API key
- [x] Track usage per endpoint
- [x] Build analytics aggregation workers
- [x] Build historical usage reports

## Phase 8 — Event-Driven Architecture

- [x] Set up RabbitMQ (optional `messaging` compose profile; the PostgreSQL transactional outbox is the primary broker)
- [x] Publish API usage events
- [x] Create analytics consumers
- [x] Implement background workers
- [x] Add job retry mechanisms
- [x] Implement dead-letter queues (`dead_letter` status after `max_attempts`)
- [x] Build scheduled jobs (recorded in `scheduled_job_runs`)
- [x] Implement idempotent event processing (`processed_events` per consumer)
- [x] Add event delivery monitoring (`event_deliveries`, `/events/stats`)

## Phase 9 — Webhooks & Notifications

- [x] Allow developers to register webhooks
- [x] Create event subscription management
- [x] Generate HMAC signatures (canonical sorted-key payload, secret returned only on create)
- [x] Deliver webhook events asynchronously
- [x] Implement exponential backoff
- [x] Store webhook delivery history
- [x] Add webhook retry functionality
- [x] Add email notifications (simulated provider: persisted notification on `email` channel)

## Phase 10 — Billing & Subscriptions

- [x] Create subscription plans (seeded `free`, `pro`, `team`)
- [x] Implement free and paid tiers
- [x] Set monthly API quotas (enforced by the quota guard on `/apis`)
- [x] Calculate API usage (from `usage_records`)
- [x] Implement usage-based billing (overage per 1,000 requests)
- [x] Integrate payment provider (mock provider)
- [x] Generate invoices (idempotent per subscription + period)
- [x] Handle subscription upgrades and downgrades (one subscription per organization, upserted)
- [x] Process payment webhooks (HMAC-verified, idempotent)
- [x] Implement billing history

## Phase 11 — Developer Portal

- [x] Build developer dashboard
- [x] Show registered APIs
- [x] Display API keys
- [x] Create API documentation pages
- [x] Build interactive API playground
- [x] Show API usage analytics
- [x] Show rate-limit information
- [x] Show subscription details
- [x] Add API changelog
- [x] Build developer onboarding

## Phase 12 — Security & Reliability

- [x] Implement circuit breaker pattern (gateway + webhook delivery)
- [x] Implement controlled retry policies (exponential backoff with jitter)
- [x] Add upstream health checks (`/internal/health`, gateway timeouts → 502/503)
- [x] Add request correlation IDs (`x-request-id`)
- [x] Add distributed tracing (W3C `traceparent` propagation)
- [x] Implement graceful shutdown
- [x] Secure internal service communication (`x-internal-secret`, timing-safe compare)
- [x] Add secrets management (env-based secrets, Kubernetes Secret manifest placeholder)
- [x] Test tenant isolation
- [x] Perform security testing (auth/tenant-isolation integration tests)

## Phase 13 — Infrastructure & Deployment

- [x] Create Dockerfiles for services
- [x] Configure Docker Compose (control-plane, gateway, worker, portal, Postgres, Redis; RabbitMQ + Prometheus/Grafana profiles)
- [x] Set up GitHub Actions CI/CD (`.github/workflows/ci.yml`)
- [x] Deploy PostgreSQL and Redis
- [ ] Deploy the gateway to AWS (scaffolded via Terraform/Kubernetes, not provisioned)
- [ ] Configure AWS RDS and ElastiCache (scaffolded, not provisioned)
- [ ] Configure Nginx and TLS (Ingress manifest provided, TLS not provisioned)
- [x] Implement Prometheus metrics (`GET /metrics`)
- [x] Create Grafana dashboards (`infrastructure/grafana/`)
- [x] Configure Terraform infrastructure (scaffold in `infrastructure/terraform/`)
- [x] Deploy using Kubernetes (manifests in `infrastructure/k8s/`)
- [x] Perform load and stress testing (`scripts/load-test.js`, k6)

---

## Testing

All API endpoints are covered by Playwright integration tests under `test/`.

**Test suite (117 tests):**
- `test/api.test.ts` — API Management API (register, update, publish/unpublish, versions, endpoints, soft delete)
- `test/api-keys.test.ts` — API Key Management API (create, validate, revoke, rotate, auth)
- `test/user.test.ts` — User API (register, login, profile, change password, auth guards)
- `test/organization.test.ts` — Organization API (create, update, delete, auth guards)
- `test/gateway.test.ts` — Phase 5: gateway proxy, routing, header forwarding, 404 handling
- `test/rate-limiting.test.ts` — Phase 6: Redis rate limiters and response cache headers
- `test/analytics.test.ts` — Phase 7: usage tracking, grouped usage, latency percentiles, bandwidth, history, summaries
- `test/events.test.ts` — Phase 8: outbox publish/idempotency, processing, DLQ + requeue, stats, scheduled jobs, tenant isolation
- `test/webhooks-notifications.test.ts` — Phase 9: webhook CRUD, HMAC-signed delivery verification, retries, email notifications
- `test/billing.test.ts` — Phase 10: plans, subscriptions, quota guard, invoices, mock payments, signed payment webhook
- `test/portal-resilience-metrics.test.ts` — Phases 11–13: developer portal assets, correlation/tracing, internal auth, tenant isolation, `/metrics`

**Run tests:**
```bash
bun x playwright test --workers=1
```

**Typecheck:**
```bash
bun check
```

## API Routes

### User Routes (`POST /users`)
- `POST /users/register` — Register a new user
- `POST /users/login` — Login and receive JWT tokens
- `GET /users/:id` — Get user profile (authenticated)
- `PUT /users/:id` — Update user (authenticated)
- `DELETE /users/:id` — Delete user (authenticated)
- `PUT /users/:id/change-password` — Change password (authenticated)

### Organization Routes (`/organizations`)
- `POST /organizations` — Create organization (authenticated)
- `GET /organizations/:id` — Get organization (authenticated)
- `PUT /organizations/:id` — Update organization (authenticated)
- `DELETE /organizations/:id` — Soft delete organization (authenticated)

### API Routes (`/apis`)
- `POST /apis` — Register API (authenticated)
- `GET /apis/:id` — Get API by ID (authenticated)
- `GET /apis/published` — List published APIs
- `PUT /apis/:id` — Update API (authenticated)
- `DELETE /apis/:id` — Soft delete API (authenticated)
- `POST /apis/:id/publish` — Publish API
- `POST /apis/:id/unpublish` — Unpublish API
- `POST /apis/:id/versions` — Create API version
- `GET /apis/:id/versions` — List API versions
- `POST /apis/:id/endpoints` — Create API endpoint
- `GET /apis/:id/endpoints` — List API endpoints

### API Key Routes (`/api-keys`)
- `POST /api-keys` — Create API key (authenticated)
- `GET /api-keys` — List API keys (authenticated)
- `GET /api-keys/:id` — Get API key by ID (authenticated)
- `PUT /api-keys/:id` — Update API key (authenticated)
- `DELETE /api-keys/:id` — Revoke API key (authenticated)

### API Health Routes
- `GET /health` — Health check

### Analytics Routes (`/analytics`, authenticated)
- `GET /analytics/overview` — Totals, error rate, latency percentiles, bandwidth
- `GET /analytics/usage?group_by=endpoint|user|api_key` — Grouped usage
- `GET /analytics/latency` — p50/p95/p99 overall and per endpoint
- `GET /analytics/status-codes` — Status class/code distribution
- `GET /analytics/bandwidth` — Upload/download bytes
- `GET /analytics/history?granularity=day|hour` — Time-series buckets
- `POST /analytics/aggregate` — Build daily summaries
- `GET /analytics/summaries` — List daily summaries

### Event Routes (`/events`, authenticated) — Phase 8 outbox
- `POST /events` — Publish event (`event_key` idempotency)
- `GET /events` — List events in caller scope (`status`, `type`, `organization_id` filters)
- `GET /events/:id` — Get event (tenant-scoped)
- `POST /events/process` — Drain pending events through consumers
- `POST /events/:id/retry` — Requeue failed/dead-lettered event
- `GET /events/stats` — Per-status counts
- `GET /events/scheduled-jobs` — Scheduled job run history

### Webhook Routes (`/webhooks`, authenticated) — Phase 9
- `POST /webhooks` — Create webhook (returns `signing_secret` once)
- `GET /webhooks` — List webhooks (secret never exposed)
- `GET /webhooks/:id` — Get webhook (owner only)
- `PUT /webhooks/:id` — Update webhook
- `DELETE /webhooks/:id` — Delete webhook
- `POST /webhooks/:id/test` — Send signed ping delivery
- `GET /webhooks/:id/deliveries` — Delivery history (attempts, signature, status)
- `POST /webhooks/:id/deliveries/:deliveryId/retry` — Retry a failed delivery

### Notification Routes (`/notifications`, authenticated) — Phase 9
- `GET /notifications?unread=true|false` — List notifications
- `GET /notifications/unread-count` — Unread count
- `POST /notifications` — Create notification (`in_app` or `email` channel)
- `PATCH /notifications/:id/read` — Mark one as read
- `PATCH /notifications/read-all` — Mark all as read

### Billing Routes (`/billing`) — Phase 10
- `GET /billing/plans` — List subscription plans (authenticated)
- `POST /billing/subscriptions` — Subscribe organization (upsert, one per org)
- `GET /billing/subscriptions/organization/:organizationId` — Get subscription
- `POST /billing/subscriptions/:id/cancel` — Cancel subscription
- `POST /billing/invoices/generate` — Generate invoice for a subscription/period
- `GET /billing/invoices/organization/:organizationId` — Billing history
- `POST /billing/invoices/:id/pay` — Pay invoice (mock provider)
- `POST /billing/webhook` — Payment provider webhook (public, HMAC `x-billing-signature`)

### Metrics & Internal Routes — Phases 12–13
- `GET /metrics` — Prometheus metrics (public; `?format=json` for JSON snapshot)
- `GET /internal/health` — DB/Redis/event health (requires `x-internal-secret`)
- `POST /internal/events/process` — Trigger outbox processing (internal)
- `POST /internal/jobs/usage-aggregation` — Trigger aggregation (internal)
- `POST /internal/jobs/billing-invoices` — Trigger invoice generation (internal)

### Developer Portal — Phase 11
- `GET /portal/` — Dashboard, API catalog, API keys, subscription, playground, docs, onboarding (also served standalone on `PORTAL_PORT || 5173`)

---

## Development Rules

For every feature:

1. Understand the requirement.
2. Design the database schema.
3. Design API endpoints.
4. Implement business logic.
5. Add validation and security.
6. Write unit tests.
7. Write integration tests.
8. Test edge cases.
9. Update API documentation.
10. Commit changes to GitHub.

## Engineering Principles

- Start with a modular monolith for the control plane.
- Keep the gateway data plane separate.
- Use asynchronous processing for analytics and logs.
- Never trust client-supplied API usage counters.
- Implement tenant isolation from the beginning.
- Test concurrency and rate-limit correctness.
- Measure performance before optimizing.
- Do not introduce microservices without a clear reason.

## Final Project Objective

Build a scalable API infrastructure platform with dynamic routing, secure API key management, distributed rate limiting, usage-based billing, asynchronous analytics, developer onboarding, observability, and cloud deployment.