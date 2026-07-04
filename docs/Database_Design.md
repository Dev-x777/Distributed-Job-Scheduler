# Distributed Job Scheduler: Database Design

## Schema Overview

The database is built on PostgreSQL, utilizing its relational nature and transactional capabilities to provide a robust distributed queue without needing an external message broker like Redis.

### Tables & Relationships

1. **User & Organization**: Supports multitenancy and Role-Based Access Control (RBAC). A User can belong to multiple Organizations, joined by `OrganizationMember`.
2. **Project**: Projects belong to an Organization. This provides a logical grouping for Queues.
3. **Queue**: Belongs to a Project. Contains configuration:
   - `priority`: Higher priority queues get processed first by workers polling multiple queues.
   - `concurrencyLimit`: Enforced during atomic worker claiming so a queue cannot exceed its configured running job count.
   - `retryPolicy`: A PostgreSQL JSON value configuring Fixed, Linear, or Exponential backoff.
4. **Job**: Belongs to a Queue. Represents a task to be executed.
   - **Statuses**: `QUEUED`, `SCHEDULED`, `CLAIMED`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`.
   - **Fields**: `runAt` (for scheduled/delayed jobs), `payload`, `retryCount`.
   - **Indexes**: Critical indexes on `(status, runAt)` and `(queueId, status, priority, runAt)` to ensure that worker polling (`SELECT ... FOR UPDATE SKIP LOCKED`) is extremely fast.
5. **JobExecution**: A log of every attempt made to run a job. Includes timestamps, status (`COMPLETED`, `FAILED`), and error messages.
6. **Worker**: Tracks active worker processes. Workers update their `lastHeartbeatAt`.
7. **DeadLetterQueue**: Jobs that exceed their `maxRetries` are moved here for manual inspection and potential requeuing.

## Concurrency & Performance Considerations

- **Atomic Claiming**: We use PostgreSQL's `FOR UPDATE SKIP LOCKED`. The claim query locks eligible rows, ranks them per queue, subtracts current running counts, and updates only jobs that fit the queue's `concurrencyLimit`.
- **Idempotency & Foreign Keys**: `Job.idempotencyKey` prevents duplicate enqueue requests, and `Job.claimedBy` is a nullable foreign key to `Worker.id`. If a worker misses heartbeats, ghost recovery safely reverts its running jobs to `QUEUED`.
- **Normalization**: High normalization is maintained for multitenancy. `JobExecution` and `JobLog` keep attempts and logs out of the hot job polling path, while PostgreSQL enum columns constrain status/role/log values.
- **Cascading Behavior**: Organization membership, projects, queues, jobs, executions, logs, scheduled jobs, and DLQ records cascade through ownership boundaries. Claimed jobs set `claimedBy` to null if a worker row is removed.
