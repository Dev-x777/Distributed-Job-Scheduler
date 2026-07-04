import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { userCanAccessProject, userCanAccessQueue, requireOrgRole } from '../authz';

const router = Router();
router.use(authenticate);

const retryPolicySchema = z.object({
  type: z.enum(['FIXED', 'LINEAR', 'EXPONENTIAL']),
  backoffBase: z.number().min(100), // ms
});

const createQueueSchema = z.object({
  name: z.string().min(1),
  projectId: z.string().uuid(),
  priority: z.number().int().default(0),
  concurrencyLimit: z.number().int().min(1).default(10),
  retryPolicy: retryPolicySchema.default({ type: 'EXPONENTIAL', backoffBase: 1000 }),
});

router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = createQueueSchema.parse(req.body);
    const userId = req.user!.id;

    // Verify user has access to project
    if (!(await userCanAccessProject(userId, data.projectId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const queue = await prisma.queue.create({
      data: {
        name: data.name,
        projectId: data.projectId,
        priority: data.priority,
        concurrencyLimit: data.concurrencyLimit,
        retryPolicy: data.retryPolicy,
      },
    });

    res.status(201).json(queue);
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
    const projectId = req.query.projectId as string;
    if (!projectId) {
      res.status(400).json({ error: 'projectId query parameter is required' });
      return;
    }

    const userId = req.user!.id;
    if (!(await userCanAccessProject(userId, projectId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const queues = await prisma.queue.findMany({
      where: { projectId },
      include: {
        _count: {
          select: { jobs: { where: { status: 'QUEUED' } } }
        }
      }
    });

    res.json(queues);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id/pause', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const queueId = req.params.id as string;
    if (!(await requireOrgRole(req.user!.id, queueId, 'ADMIN'))) {
      res.status(403).json({ error: 'Forbidden: Requires ADMIN role' });
      return;
    }

    const queue = await prisma.queue.update({
      where: { id: queueId },
      data: { isPaused: true }
    });
    res.json(queue);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id/resume', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const queueId = req.params.id as string;
    if (!(await requireOrgRole(req.user!.id, queueId, 'ADMIN'))) {
      res.status(403).json({ error: 'Forbidden: Requires ADMIN role' });
      return;
    }

    const queue = await prisma.queue.update({
      where: { id: queueId },
      data: { isPaused: false }
    });
    res.json(queue);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
