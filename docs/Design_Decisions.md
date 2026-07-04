# Design Decisions & Trade-offs

This document captures the major architectural and engineering decisions made during the design of the Distributed Job Scheduler, along with the trade-offs considered for each.

## 1. Database as the Queue (PostgreSQL vs Redis/RabbitMQ)

**Decision**: Use PostgreSQL as both the persistent store and the job queue.

**Rationale**: A common architecture uses Redis or RabbitMQ as a message broker alongside a relational database for metadata. We intentionally chose a single-database approach because:

- **Atomicity**: Job claiming, status updates, and execution logging happen in a single ACID transaction. There is no risk of a job being dequeued from Redis but the status update to Postgres failing.
- **Consistency**: The queue state and job metadata are always in sync. There is never a window where the broker says "claimed" but the database says "queued."
- **Operational simplicity**: One fewer service to deploy, monitor, and maintain. For a team of interns or a small startup, this reduces operational burden significantly.
- **Durability**: All job state survives restarts. Redis with AOF provides durability, but PostgreSQL's WAL is battle-tested.

**Trade-off**: PostgreSQL polling is less efficient than a push-based broker at very high throughput (>10k jobs/sec). For the scale this project targets (hundreds of jobs/sec), the polling overhead is negligible, and the `FOR UPDATE SKIP LOCKED` mechanism provides near-zero contention.

## 2. Polling vs Event-Driven Worker Architecture

**Decision**: Workers poll the database on a fixed interval (2 seconds).

**Rationale**:
- **Simplicity**: Polling is trivial to implement, debug, and reason about. There are no complex subscription mechanisms or acknowledgment protocols.
- **Resilience**: If a worker crashes and restarts, it simply resumes polling. There is no need to re-establish a subscription or worry about missed events.
- **Back-pressure**: The `BATCH_SIZE` constant (5 jobs per poll) provides natural back-pressure. Workers never claim more work than they can handle.

**Trade-off**: Polling introduces a latency floor equal to the poll interval (2 seconds worst case). For real-time use cases (sub-100ms), an event-driven approach with PostgreSQL `LISTEN/NOTIFY` or a dedicated broker would be necessary.

## 3. `FOR UPDATE SKIP LOCKED` for Atomic Claiming

**Decision**: Use PostgreSQL's `SELECT ... FOR UPDATE SKIP LOCKED` inside a transaction to atomically claim jobs.

**Rationale**: This is the standard pattern for implementing a reliable work queue in PostgreSQL. The `SKIP LOCKED` clause means that if Worker A is currently claiming a row, Worker B's query simply skips that row instead of blocking. This provides:
- **Zero deadlocks**: Workers never wait on each other.
- **No duplicate execution**: A job can only be claimed by one worker.
- **No external coordination**: No need for Redis SETNX or distributed locks.

**Trade-off**: This pattern requires PostgreSQL specifically — it does not work with MySQL's `SKIP LOCKED` (which has different semantics) or SQLite (which has no row-level locking). We provide a SQLite fallback for development that uses transaction-level locking, which is safe for single-worker setups.

## 4. Monorepo with npm Workspaces

**Decision**: Structure the project as a monorepo with `api/`, `worker/`, `frontend/`, and `shared/` as npm workspaces.

**Rationale**:
- **Shared code**: The Prisma client is generated once in `shared/` and consumed by both `api/` and `worker/`. This guarantees they always use the same schema.
- **Unified dependency management**: One `npm install` at the root installs everything.
- **Simplified development**: Developers can run all services from a single terminal session.

**Trade-off**: Monorepos can become unwieldy at scale and require more sophisticated tooling (Turborepo, Nx). For a project of this size, npm workspaces are the right level of simplicity.

## 5. Retry Policy Design (Per-Queue vs Per-Job)

**Decision**: Retry policies are configured at the queue level, not the job level.

**Rationale**: In most production systems (Sidekiq, BullMQ, AWS SQS), retry behavior is a property of the queue, not individual jobs. This provides:
- **Consistency**: All jobs in a queue follow the same failure handling strategy.
- **Simpler API**: Users configure retry once when creating a queue, not on every job.
- **Override capability**: Individual jobs specify `maxRetries` which can override the queue default.

**Trade-off**: Some use cases benefit from per-job retry policies (e.g., a critical payment job that should retry more aggressively). Our design allows `maxRetries` per job but not per-job backoff type.

## 6. JWT Authentication (Stateless vs Session-Based)

**Decision**: Use stateless JWT tokens for API authentication.

**Rationale**:
- **Scalability**: No server-side session store needed. Any API instance can validate a token.
- **Simplicity**: The token contains the user ID, so we don't need a session lookup on every request.
- **Standard**: JWTs are the industry standard for API authentication.

**Trade-off**: JWTs cannot be revoked without a blacklist. For this project, the risk is acceptable. In production, we would add a Redis-backed token blacklist or use short-lived tokens with refresh token rotation.

## 7. PostgreSQL-Only Runtime

**Decision**: Require PostgreSQL for development and production.

**Rationale**: The core assignment is distributed scheduling, and the correctness story depends on PostgreSQL features: row-level locking, `FOR UPDATE SKIP LOCKED`, JSON fields, enum constraints, transactional updates, and aggregate SQL for operational metrics. Keeping one database provider avoids a split-brain implementation where development behavior differs from production concurrency behavior.

**Trade-off**: Developers need Docker or a local PostgreSQL instance. The `docker-compose.yml` file keeps that setup lightweight, and the benefit is that every local run exercises the same locking semantics expected in production.

## 8. Custom Vanilla CSS over Tailwind/UI Libraries

**Decision**: Write all frontend styles from scratch using Vanilla CSS custom properties.

**Rationale**:
- **Zero dependencies**: No Tailwind build step, no CSS-in-JS runtime, no component library version conflicts.
- **Full control**: Every pixel is intentional. The glassmorphism effects, animations, and responsive breakpoints are tuned exactly to the design.
- **Performance**: No unused CSS to purge, no runtime style injection.

**Trade-off**: More initial development time compared to Tailwind. This is acceptable for a project that is evaluated on engineering quality and aesthetics.

## 9. Ghost Job Recovery via Heartbeat Monitoring

**Decision**: Workers send periodic heartbeats (every 10 seconds). A background task checks for workers that have missed 3 consecutive heartbeats (30 seconds) and requeues their jobs.

**Rationale**: In a distributed system, workers can crash unexpectedly (OOM, network partition, hardware failure). Without ghost job recovery, jobs claimed by dead workers would remain in `RUNNING` status forever.

**Trade-off**: The 30-second detection window means a crashed worker's jobs will not be retried for up to 30 seconds. For most background job use cases, this latency is acceptable. For lower latency, we could reduce the heartbeat interval at the cost of more database writes.

## 10. Separate Worker Process vs In-Process

**Decision**: The worker is a completely separate Node.js process from the API server.

**Rationale**:
- **Isolation**: A misbehaving job (memory leak, infinite loop) cannot bring down the API.
- **Independent scaling**: You can run 1 API server and 10 workers, or 5 API servers and 2 workers.
- **Deployment flexibility**: Workers can run on different machines, in different availability zones.

**Trade-off**: Slightly more operational complexity — you need to manage two process types instead of one. This is the standard production pattern and is worth the trade-off.

## 11. Real-time WebSockets via PostgreSQL `LISTEN/NOTIFY`

**Decision**: Use PostgreSQL's native pub/sub (`pg_notify`) to bridge the Worker process and the API server for WebSocket pushes.

**Rationale**: Since the worker and API are separate processes, if a worker completes a job, the API server needs to know so it can push a WebSocket event to the React dashboard. Instead of adding Redis just for pub/sub, we utilize Postgres `NOTIFY 'job_updates', payload`. The API server `LISTEN`s to this channel and emits a Socket.io event to clients.
- **Zero extra infrastructure**: Completely removes the need for Redis pub/sub.
- **Immediate UX**: The React dashboard updates instantly without polling.

**Trade-off**: Postgres pub/sub is strictly for lightweight notifications (string payloads). It is not meant for heavy messaging, but it perfectly fits our use case of sending simple job ID invalidation triggers.

## 12. Strict Hierarchy & Role-Based Access Control (RBAC)

**Decision**: Enforce a strict `Organization -> Project -> Queue -> Job` hierarchy for multi-tenancy.

**Rationale**: This architecture allows the platform to be used as a multi-tenant SaaS. A user is authenticated and checked against their `OrganizationMember` role. All dashboard aggregate queries (e.g., total completed jobs) are actively filtered at the database level using efficient `IN` clauses based on pre-fetched, authorized `queueIds`.
- **Security**: Complete data isolation between tenants.
- **Performance**: Pre-resolving authorized queues prevents massive nested `JOIN`s on the massive `Job` table, resulting in sub-millisecond dashboard queries.

**Trade-off**: Slightly more complex API route handlers to ensure every request asserts the organizational hierarchy boundaries before fetching data.
