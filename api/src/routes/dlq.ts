import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { userCanAccessQueue } from '../authz';

const router = Router();
router.use(authenticate);

// Mock AI Failure Summary Generator
router.get('/:id/ai-summary', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const dlqId = req.params.id as string;
    
    const dlq = await prisma.deadLetterQueue.findUnique({
      where: { id: dlqId },
    });
    
    if (!dlq) {
      res.status(404).json({ error: 'DLQ entry not found' });
      return;
    }
    
    if (!(await userCanAccessQueue(req.user!.id, dlq.queueId))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // Heuristics for "AI" summary
    const reason = dlq.failureReason.toLowerCase();
    let summary = `The job failed after max retries. `;
    let recommendation = `Review the job payload and consider requeuing.`;

    if (reason.includes('timeout')) {
      summary += 'The primary cause appears to be a network or execution timeout.';
      recommendation = 'Increase the timeout duration or check if upstream services are responding.';
    } else if (reason.includes('validation') || reason.includes('type')) {
      summary += 'The primary cause appears to be a payload validation error.';
      recommendation = 'Check the job schema and ensure the payload matches expected types.';
    } else if (reason.includes('rate limit')) {
      summary += 'The primary cause appears to be an upstream rate limit.';
      recommendation = 'Increase the Exponential Backoff multiplier in the queue configuration.';
    } else {
      summary += `The reported error was: "${dlq.failureReason}".`;
      recommendation = 'Inspect the application logs for a detailed stack trace.';
    }

    res.json({
      summary,
      recommendation,
      generatedAt: new Date(),
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
