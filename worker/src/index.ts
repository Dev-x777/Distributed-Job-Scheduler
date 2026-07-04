import dotenv from 'dotenv';
import { prisma } from './db';
import { cronMatchesNow } from './cron';
import { v4 as uuidv4 } from 'uuid';
import os from 'os';

dotenv.config({ path: '../../.env' });

const WORKER_ID = uuidv4();
const HOSTNAME = os.hostname();
let isShuttingDown = false;

const BATCH_SIZE = 5;
const POLL_INTERVAL_MS = 2000;
const HEARTBEAT_INTERVAL_MS = 10000;
const CRON_CHECK_INTERVAL_MS = 15000;

// ──────────────────────────────────────────────────────────────────────────────
// Heartbeat — registers this worker and logs heartbeat history
// ──────────────────────────────────────────────────────────────────────────────

async function sendHeartbeat() {
  try {
    await prisma.$transaction([
      prisma.worker.upsert({
        where: { id: WORKER_ID },
        update: { lastHeartbeatAt: new Date(), status: 'ONLINE' },
        create: {
          id: WORKER_ID,
          hostname: HOSTNAME,
          queueIds: [],
          status: 'ONLINE',
        },
      }),
      prisma.workerHeartbeat.create({
        data: { workerId: WORKER_ID },
      }),
    ]);
    console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Heartbeat sent.`);
  } catch (error) {
    console.error(`[Worker ${WORKER_ID.slice(0, 8)}] Heartbeat failed:`, error);
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Retry backoff calculator
// ──────────────────────────────────────────────────────────────────────────────

function calculateNextRetry(retryPolicy: any, retryCount: number): Date {
  let delay = 0;
  if (!retryPolicy) return new Date();

  switch (retryPolicy.type) {
    case 'FIXED':
      delay = retryPolicy.backoffBase;
      break;
    case 'LINEAR':
      delay = retryPolicy.backoffBase * (retryCount + 1);
      break;
    case 'EXPONENTIAL':
      delay = retryPolicy.backoffBase * Math.pow(2, retryCount);
      break;
    default:
      delay = 1000;
  }
  return new Date(Date.now() + delay);
}

// ──────────────────────────────────────────────────────────────────────────────
// Job processing — executes a single job and handles outcome
// ──────────────────────────────────────────────────────────────────────────────

async function processJob(job: any) {
  const startedAt = new Date();
  const shortId = job.id.slice(0, 8);
  console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Processing job ${shortId} (Queue: ${job.queueId.slice(0, 8)})`);

  // Log the start of execution
  await prisma.jobLog.create({
    data: { jobId: job.id, level: 'INFO', message: `Execution started by worker ${WORKER_ID.slice(0, 8)}` },
  });

  let status = 'COMPLETED';
  let errorMessage: string | null = null;

  try {
    const payload = typeof job.payload === 'object' && job.payload !== null ? job.payload : {};
    const simulatedDurationMs = Number(payload.durationMs ?? 250);

    // Simulate an executable handler. Test failures are deterministic via payload.
    await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(simulatedDurationMs, 0), 5000)));

    if (payload.fail === true) {
      throw new Error(String(payload.errorMessage || 'Job requested failure'));
    }

    console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Job ${shortId} completed successfully.`);
  } catch (error: any) {
    status = 'FAILED';
    errorMessage = error.message;
    console.error(`[Worker ${WORKER_ID.slice(0, 8)}] Job ${shortId} failed:`, errorMessage);
  }

  const completedAt = new Date();
  const durationMs = completedAt.getTime() - startedAt.getTime();

  if (status === 'COMPLETED') {
    await prisma.$transaction(async (tx) => {
      await tx.job.update({
        where: { id: job.id },
        data: { status: 'COMPLETED', completedAt },
      });
      await tx.jobExecution.create({
        data: { jobId: job.id, workerId: WORKER_ID, status: 'COMPLETED', startedAt, completedAt },
      });
      await tx.jobLog.create({
        data: { jobId: job.id, level: 'INFO', message: `Completed in ${durationMs}ms` },
      });
      
      // Resolve DAG Dependencies
      const dependentJobs = await tx.job.findMany({
        where: { dependencies: { some: { id: job.id } }, status: 'WAITING' },
        include: { dependencies: { select: { status: true } } }
      });
      
      for (const depJob of dependentJobs) {
        const allCompleted = depJob.dependencies.every(d => d.status === 'COMPLETED');
        if (allCompleted) {
          await tx.job.update({
            where: { id: depJob.id },
            data: { status: 'QUEUED' }
          });
          await tx.jobLog.create({
            data: { jobId: depJob.id, level: 'INFO', message: `Dependencies met, job QUEUED.` },
          });
        }
      }
      
      // Notify WebSockets
      await tx.$executeRaw`SELECT pg_notify('job_updates', ${job.id})`;
    });

    // Fire webhook (Best effort, non-blocking)
    if (job.webhookUrl) {
      fetch(job.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: job.id, status: 'COMPLETED', durationMs })
      }).catch(e => console.error(`[Worker] Webhook failed for ${shortId}:`, e.message));
    }
  } else {
    // Failed — decide between retry or DLQ
    const queue = await prisma.queue.findUnique({ where: { id: job.queueId } });
    let retryPolicy = { type: 'EXPONENTIAL', backoffBase: 1000 };
    if (queue?.retryPolicy) {
      try {
        retryPolicy = queue.retryPolicy as any;
      } catch (e) {}
    }

    const newRetryCount = job.retryCount + 1;
    if (newRetryCount >= job.maxRetries) {
      // Move to Dead Letter Queue
      await prisma.$transaction([
        prisma.job.update({ where: { id: job.id }, data: { status: 'FAILED', completedAt } }),
        prisma.deadLetterQueue.create({
          data: {
            jobId: job.id,
            queueId: job.queueId,
            failureReason: errorMessage || 'Unknown error',
            payload: job.payload || {},
          },
        }),
        prisma.jobExecution.create({
          data: { jobId: job.id, workerId: WORKER_ID, status: 'FAILED', errorMessage, startedAt, completedAt },
        }),
        prisma.jobLog.create({
          data: { jobId: job.id, level: 'ERROR', message: `Permanently failed after ${newRetryCount} attempts: ${errorMessage}. Moved to DLQ.` },
        }),
        prisma.$executeRaw`SELECT pg_notify('job_updates', ${job.id})`
      ]);
      console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Job ${shortId} moved to DLQ.`);
      
      if (job.webhookUrl) {
        fetch(job.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobId: job.id, status: 'FAILED', error: errorMessage })
        }).catch(e => console.error(`[Worker] Webhook failed for ${shortId}:`, e.message));
      }
    } else {
      // Schedule retry
      const nextRunAt = calculateNextRetry(retryPolicy, job.retryCount);
      await prisma.$transaction([
        prisma.job.update({
          where: { id: job.id },
          data: { status: 'SCHEDULED', retryCount: newRetryCount, runAt: nextRunAt, claimedBy: null, claimedAt: null },
        }),
        prisma.jobExecution.create({
          data: { jobId: job.id, workerId: WORKER_ID, status: 'FAILED', errorMessage, startedAt, completedAt },
        }),
        prisma.jobLog.create({
          data: { jobId: job.id, level: 'WARN', message: `Attempt ${newRetryCount}/${job.maxRetries} failed. Retrying at ${nextRunAt.toISOString()}.` },
        }),
        prisma.$executeRaw`SELECT pg_notify('job_updates', ${job.id})`
      ]);
      console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Job ${shortId} scheduled for retry at ${nextRunAt.toISOString()}.`);
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Polling — atomically claim and process jobs, respecting concurrencyLimit
// ──────────────────────────────────────────────────────────────────────────────

const SHARD_ID = process.env.SHARD_ID || 'default';

async function pollJobs() {
  if (isShuttingDown) return;

  try {
    let claimedJobs: any[] = [];

    claimedJobs = await prisma.$transaction(async (tx) => {
      // Enforces pause state, priority order, per-queue concurrency, and atomicity.
      // Also filters by SHARD_ID
      const rawJobs = await tx.$queryRaw`
        WITH running_counts AS (
          SELECT "queueId", COUNT(*)::int AS running
          FROM "Job"
          WHERE status = 'RUNNING'::"JobStatus"
          GROUP BY "queueId"
        ),
        locked_jobs AS (
          SELECT
            j.id,
            j."queueId",
            j.priority,
            j."runAt",
            j."createdAt",
            q.priority AS queue_priority,
            q."concurrencyLimit",
            COALESCE(rc.running, 0) AS running
          FROM "Job" j
          JOIN "Queue" q ON q.id = j."queueId"
          LEFT JOIN running_counts rc ON rc."queueId" = j."queueId"
          WHERE j.status IN ('QUEUED'::"JobStatus", 'SCHEDULED'::"JobStatus")
            AND j."runAt" <= NOW()
            AND q."isPaused" = false
            AND q."shardKey" = ${SHARD_ID}
          ORDER BY q.priority DESC, j.priority DESC, j."runAt" ASC, j."createdAt" ASC
          FOR UPDATE OF j, q SKIP LOCKED
        ),
        locked_candidates AS (
          SELECT
            id,
            "queueId",
            "concurrencyLimit",
            running,
            ROW_NUMBER() OVER (
              PARTITION BY "queueId"
              ORDER BY priority DESC, "runAt" ASC, "createdAt" ASC
            ) AS queue_rank,
            queue_priority,
            priority,
            "runAt",
            "createdAt"
          FROM locked_jobs
        ),
        eligible_jobs AS (
          SELECT id
          FROM locked_candidates
          WHERE running + queue_rank <= "concurrencyLimit"
          ORDER BY queue_priority DESC, priority DESC, "runAt" ASC, "createdAt" ASC
          LIMIT ${BATCH_SIZE}
        )
        UPDATE "Job"
        SET status = 'RUNNING'::"JobStatus", "claimedBy" = ${WORKER_ID}, "claimedAt" = NOW()
        WHERE id IN (SELECT id FROM eligible_jobs)
        RETURNING *;
      `;
      
      if (Array.isArray(rawJobs) && rawJobs.length > 0) {
        // Emit NOTIFY that these jobs are now RUNNING
        for (const r of rawJobs) {
          await tx.$executeRaw`SELECT pg_notify('job_updates', ${r.id})`;
        }
      }
      return Array.isArray(rawJobs) ? rawJobs : [];
    });

    if (claimedJobs.length > 0) {
      console.log(`[Worker ${WORKER_ID.slice(0, 8)}] [Shard ${SHARD_ID}] Claimed ${claimedJobs.length} jobs.`);
      await Promise.allSettled(claimedJobs.map(processJob));
    }
  } catch (error) {
    console.error(`[Worker ${WORKER_ID.slice(0, 8)}] Polling error:`, error);
  } finally {
    if (!isShuttingDown) {
      setTimeout(pollJobs, POLL_INTERVAL_MS);
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Cron scheduler — checks ScheduledJob table and enqueues due recurring jobs
// ──────────────────────────────────────────────────────────────────────────────


async function checkCronJobs() {
  if (isShuttingDown) return;

  try {
    const scheduledJobs = await prisma.scheduledJob.findMany({
      where: { isActive: true },
    });

    for (const sj of scheduledJobs) {
      if (cronMatchesNow(sj.cronExpression)) {
        // Avoid duplicate enqueue: check if we already ran this minute
        const oneMinuteAgo = new Date(Date.now() - 60000);
        if (sj.lastRunAt && sj.lastRunAt > oneMinuteAgo) continue;

        await prisma.$transaction([
          prisma.job.create({
            data: {
              queueId: sj.queueId,
              name: sj.name,
              payload: sj.payload as any,
              status: 'QUEUED',
              priority: sj.priority,
              maxRetries: sj.maxRetries,
            },
          }),
          prisma.scheduledJob.update({
            where: { id: sj.id },
            data: { lastRunAt: new Date() },
          }),
        ]);
        console.log(`[Cron] Enqueued recurring job: ${sj.name}`);
      }
    }
  } catch (error) {
    console.error('[Cron] Error checking scheduled jobs:', error);
  } finally {
    if (!isShuttingDown) {
      setTimeout(checkCronJobs, CRON_CHECK_INTERVAL_MS);
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Ghost job recovery — requeues jobs stuck on dead workers
// ──────────────────────────────────────────────────────────────────────────────

async function recoverGhostJobs() {
  if (isShuttingDown) return;
  try {
    const deadThreshold = new Date(Date.now() - HEARTBEAT_INTERVAL_MS * 3);

    const deadWorkers = await prisma.worker.findMany({
      where: { lastHeartbeatAt: { lt: deadThreshold }, status: 'ONLINE' },
    });

    if (deadWorkers.length > 0) {
      const deadWorkerIds = deadWorkers.map(w => w.id);

      await prisma.worker.updateMany({
        where: { id: { in: deadWorkerIds } },
        data: { status: 'OFFLINE' },
      });

      const res = await prisma.job.updateMany({
        where: {
          claimedBy: { in: deadWorkerIds },
          status: { in: ['CLAIMED', 'RUNNING'] },
        },
        data: { status: 'QUEUED', claimedBy: null, claimedAt: null },
      });

      if (res.count > 0) {
        console.log(`[System] Recovered ${res.count} ghost jobs from ${deadWorkers.length} dead workers.`);
      }
    }
  } catch (error) {
    console.error('[System] Ghost job recovery error:', error);
  } finally {
    if (!isShuttingDown) {
      setTimeout(recoverGhostJobs, 30000);
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Graceful shutdown
// ──────────────────────────────────────────────────────────────────────────────

function shutdown() {
  console.log(`\n[Worker ${WORKER_ID.slice(0, 8)}] Shutting down gracefully...`);
  isShuttingDown = true;
  prisma.worker
    .update({ where: { id: WORKER_ID }, data: { status: 'OFFLINE' } })
    .then(() => {
      console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Marked offline. Goodbye.`);
      process.exit(0);
    })
    .catch(() => process.exit(1));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// ──────────────────────────────────────────────────────────────────────────────
// Startup
// ──────────────────────────────────────────────────────────────────────────────

async function start() {
  console.log(`[Worker ${WORKER_ID.slice(0, 8)}] Starting up...`);
  await sendHeartbeat();
  setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
  recoverGhostJobs();
  checkCronJobs();
  pollJobs();
}

start().catch((error) => {
  console.error(`[Worker ${WORKER_ID.slice(0, 8)}] Startup failed:`, error);
  process.exit(1);
});
