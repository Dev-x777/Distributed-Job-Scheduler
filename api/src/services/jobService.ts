import { JobStatus } from '@prisma/client';
import { prisma } from '../db';

export class JobService {
  static async batchCreateJobs(jobsData: any[]) {
    return prisma.$transaction(async (tx) => {
      const results = [];
      for (const job of jobsData) {
        if (job.idempotencyKey) {
          const existing = await tx.job.findUnique({ where: { idempotencyKey: job.idempotencyKey } });
          if (existing) {
            results.push(existing);
            continue;
          }
        }

        const dependencies = job.dependencies || [];
        
        results.push(await tx.job.create({
          data: {
            queueId: job.queueId,
            name: job.name,
            payload: job.payload,
            priority: job.priority,
            maxRetries: job.maxRetries,
            idempotencyKey: job.idempotencyKey,
            webhookUrl: job.webhookUrl,
            status: dependencies.length > 0 ? 'WAITING' : (job.runAt ? 'SCHEDULED' : 'QUEUED'),
            runAt: job.runAt ? new Date(job.runAt) : new Date(),
            dependencies: dependencies.length > 0 ? { connect: dependencies.map((id: string) => ({ id })) } : undefined,
          }
        }));
      }
      return results;
    });
  }

  static async getPaginatedJobs(queueId: string, status: JobStatus | null, page: number, limit: number) {
    const where = {
      queueId,
      ...(status && { status })
    };

    const jobs = await prisma.job.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    const total = await prisma.job.count({ where });

    return {
      data: jobs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    };
  }

  static async cancelJob(jobId: string) {
    return prisma.job.update({
      where: { id: jobId },
      data: { status: 'CANCELLED' },
    });
  }

  static async retryJob(jobId: string) {
    return prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'QUEUED',
        retryCount: 0,
        claimedBy: null,
        claimedAt: null,
        completedAt: null,
        runAt: new Date(),
      },
    });
  }

  static async createScheduledJob(data: any) {
    return prisma.scheduledJob.create({
      data: {
        queueId: data.queueId,
        name: data.name,
        payload: data.payload,
        cronExpression: data.cronExpression,
        maxRetries: data.maxRetries,
        priority: data.priority,
        nextRunAt: new Date(), // First run immediately
      },
    });
  }

  static async getJobById(jobId: string) {
    return prisma.job.findUnique({ where: { id: jobId } });
  }

  static async getQueueById(queueId: string) {
    return prisma.queue.findUnique({ where: { id: queueId } });
  }
}
