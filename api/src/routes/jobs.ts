import { JobStatus } from '@prisma/client';
import { Router, Response } from 'express';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth';
import { userCanAccessQueue } from '../authz';
import { JobService } from '../services/jobService';

const router = Router();
router.use(authenticate);

const createJobSchema = z.object({
  queueId: z.string().uuid(),
  name: z.string().min(1),
  payload: z.record(z.string(), z.any()).default({}),
  priority: z.number().int().default(0),
  maxRetries: z.number().int().default(3),
  runAt: z.string().datetime().optional(), // For delayed/scheduled jobs
  idempotencyKey: z.string().min(8).max(200).optional(),
  dependencies: z.array(z.string().uuid()).optional(),
  webhookUrl: z.string().url().optional(),
});

const batchCreateJobSchema = z.array(createJobSchema);
const jobStatusSchema = z.nativeEnum(JobStatus);

router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const isBatch = Array.isArray(req.body);
    const jobsData = isBatch ? batchCreateJobSchema.parse(req.body) : [createJobSchema.parse(req.body)];
    
    if (jobsData.length === 0) {
      res.status(400).json({ error: 'Empty job list' });
      return;
    }

    const queueId = jobsData[0].queueId;
    
    // Ensure all jobs in batch belong to same queue for simplicity
    if (jobsData.some(j => j.queueId !== queueId)) {
      res.status(400).json({ error: 'All jobs in a batch must belong to the same queue' });
      return;
    }

    const queue = await JobService.getQueueById(queueId);
    if (!queue) {
      res.status(404).json({ error: 'Queue not found' });
      return;
    }

    if (!(await userCanAccessQueue(req.user!.id, queueId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const createdJobs = await JobService.batchCreateJobs(jobsData);
    res.status(201).json(isBatch ? createdJobs : createdJobs[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: (error as any).errors });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const queueId = req.query.queueId as string;
    const rawStatus = req.query.status as string | undefined;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    if (!queueId) {
      res.status(400).json({ error: 'queueId query parameter is required' });
      return;
    }

    if (!(await userCanAccessQueue(req.user!.id, queueId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const parsedStatus = rawStatus ? jobStatusSchema.safeParse(rawStatus) : null;
    if (rawStatus && !parsedStatus?.success) {
      res.status(400).json({ error: 'Invalid job status filter' });
      return;
    }

    const status = parsedStatus?.success ? parsedStatus.data : null;
    const result = await JobService.getPaginatedJobs(queueId, status, page, limit);

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Cancel a pending/scheduled job
router.patch('/:id/cancel', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const jobId = req.params.id as string;
    const job = await JobService.getJobById(jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    if (!(await userCanAccessQueue(req.user!.id, job.queueId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (!['QUEUED', 'SCHEDULED'].includes(job.status)) {
      res.status(409).json({ error: `Cannot cancel job in ${job.status} status` });
      return;
    }
    
    const updated = await JobService.cancelJob(jobId);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Retry a failed job (requeue it)
router.patch('/:id/retry', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const jobId = req.params.id as string;
    const job = await JobService.getJobById(jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    if (!(await userCanAccessQueue(req.user!.id, job.queueId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (job.status !== 'FAILED') {
      res.status(409).json({ error: 'Only failed jobs can be retried' });
      return;
    }
    
    const updated = await JobService.retryJob(jobId);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create a recurring (cron) scheduled job
const cronJobSchema = z.object({
  queueId: z.string().uuid(),
  name: z.string().min(1),
  payload: z.record(z.string(), z.any()).default({}),
  cronExpression: z.string().min(9), // e.g., "*/5 * * * *"
  maxRetries: z.number().int().default(3),
  priority: z.number().int().default(0),
});

router.post('/scheduled', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = cronJobSchema.parse(req.body);
    const queue = await JobService.getQueueById(data.queueId);
    if (!queue) {
      res.status(404).json({ error: 'Queue not found' });
      return;
    }
    if (!(await userCanAccessQueue(req.user!.id, data.queueId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const scheduled = await JobService.createScheduledJob(data);
    res.status(201).json(scheduled);
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: (error as any).errors });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

export default router;
