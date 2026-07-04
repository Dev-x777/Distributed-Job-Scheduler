import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const createProjectSchema = z.object({
  name: z.string().min(1),
  organizationId: z.string().uuid(),
});

// For simplicity in this assignment, let's allow creating organizations directly
const createOrgSchema = z.object({
  name: z.string().min(1),
});

router.post('/organizations', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name } = createOrgSchema.parse(req.body);
    const userId = req.user!.id;

    const org = await prisma.organization.create({
      data: {
        name,
        members: {
          create: {
            userId,
            role: 'ADMIN',
          },
        },
      },
    });
    res.status(201).json(org);
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: (error as any).errors });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

router.get('/organizations', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const orgs = await prisma.organization.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
    });
    res.json(orgs);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, organizationId } = createProjectSchema.parse(req.body);
    const userId = req.user!.id;

    // Verify user is in org
    const member = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const project = await prisma.project.create({
      data: { name, organizationId },
    });
    res.status(201).json(project);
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
    const userId = req.user!.id;
    const projects = await prisma.project.findMany({
      where: {
        organization: {
          members: {
            some: { userId },
          },
        },
      },
      include: {
        _count: {
          select: { queues: true }
        }
      }
    });
    res.json(projects);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
