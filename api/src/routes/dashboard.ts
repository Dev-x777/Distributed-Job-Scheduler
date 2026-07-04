import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    const [queues, projects] = await Promise.all([
      prisma.queue.findMany({
        where: {
          project: {
            organization: {
              members: { some: { userId } },
            },
          },
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        include: {
          _count: { select: { jobs: true } },
          project: {
            select: { id: true, name: true, organization: { select: { name: true } } }
          }
        },
      }),
      prisma.project.findMany({
        where: {
          organization: {
            members: { some: { userId } },
          },
        },
        select: { id: true, name: true, organization: { select: { name: true } } },
        orderBy: { name: 'asc' }
      })
    ]);

    const queueIds = queues.map((q) => q.id);

    // If user has no queues, return empty state immediately
    if (queueIds.length === 0) {
      res.json({
        jobs: [], workers: [], dlq: [], executions: [], queues: [],
        stats: { queued: 0, running: 0, completed: 0, failed: 0 },
        hourlyThroughput: []
      });
      return;
    }

    const { Prisma } = require('@prisma/client');

    const [jobs, workers, dlq, executions, hourlyThroughput, statsRaw] = await Promise.all([
      prisma.job.findMany({
        where: { queueId: { in: queueIds } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.worker.findMany({ orderBy: { lastHeartbeatAt: 'desc' } }),
      prisma.deadLetterQueue.findMany({
        where: { queueId: { in: queueIds } },
        orderBy: { failedAt: 'desc' },
        take: 50,
      }),
      prisma.jobExecution.findMany({
        where: { job: { queueId: { in: queueIds } } },
        orderBy: { startedAt: 'desc' },
        take: 100,
      }),
      prisma.$queryRaw<Array<{ hour: Date; completed: bigint }>>`
        SELECT date_trunc('hour', "completedAt") AS hour, COUNT(*)::bigint AS completed
        FROM "Job"
        WHERE status = 'COMPLETED'::"JobStatus"
          AND "completedAt" >= NOW() - INTERVAL '12 hours'
          AND "queueId" IN (${Prisma.join(queueIds)})
        GROUP BY hour
        ORDER BY hour ASC
      `,
      prisma.$queryRaw<Array<{ status: string; count: bigint }>>`
        SELECT status::text, COUNT(*)::bigint AS count
        FROM "Job"
        WHERE "queueId" IN (${Prisma.join(queueIds)})
        GROUP BY status
      `,
    ]);

    const stats = {
      queued: 0,
      running: 0,
      completed: 0,
      failed: 0,
    };

    statsRaw.forEach((row) => {
      const count = Number(row.count);
      if (['QUEUED', 'SCHEDULED', 'WAITING'].includes(row.status)) stats.queued += count;
      if (['CLAIMED', 'RUNNING'].includes(row.status)) stats.running += count;
      if (row.status === 'COMPLETED') stats.completed += count;
      if (row.status === 'FAILED') stats.failed += count;
    });

    res.json({
      jobs,
      workers,
      dlq,
      executions,
      queues,
      projects,
      stats,
      hourlyThroughput: hourlyThroughput.map((row) => ({
        hour: row.hour,
        completed: Number(row.completed),
      })),
    });
  } catch (error) {
    console.error("Dashboard Error:", error);
    res.status(500).json({ error: 'Failed to load dashboard data' });
  }
});

export default router;
