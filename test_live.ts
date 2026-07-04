import { PrismaClient } from '@prisma/client';
import { spawn } from 'child_process';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Starting Live End-to-End Test ---');

  // 1. Check DB Connection
  try {
    await prisma.$connect();
    console.log('Connected to PostgreSQL Database.');
  } catch (e) {
    console.error('❌ Failed to connect to the database. Make sure PostgreSQL is running on localhost:5432 with user/pass postgres:postgres.');
    process.exit(1);
  }

  // 2. Clear previous data
  await prisma.jobLog.deleteMany({});
  await prisma.scheduledJob.deleteMany({});
  await prisma.workerHeartbeat.deleteMany({});
  await prisma.jobExecution.deleteMany({});
  await prisma.deadLetterQueue.deleteMany({});
  await prisma.job.deleteMany({});
  await prisma.queue.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.organizationMember.deleteMany({});
  await prisma.organization.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.worker.deleteMany({});
  
  console.log('Database cleared for fresh test.');

  // 3. Setup core entities
  const passwordHash = await bcrypt.hash('admin123', 10);
  const user = await prisma.user.create({
    data: { email: 'test@admin.com', passwordHash }
  });

  const org = await prisma.organization.create({
    data: { name: 'Acme Corp' }
  });

  const project = await prisma.project.create({
    data: { name: 'E2E Testing Project', organizationId: org.id }
  });

  const queue = await prisma.queue.create({
    data: {
      name: 'High Priority Emails',
      projectId: project.id,
      priority: 10,
      retryPolicy: { type: 'FIXED', backoffBase: 1000, maxRetries: 3 }
    }
  });
  console.log(`Created Queue: ${queue.name}`);

  // 4. Enqueue 5 jobs simultaneously
  console.log('Enqueuing 5 jobs...');
  await prisma.$transaction(
    Array.from({ length: 5 }).map((_, i) => prisma.job.create({
      data: {
        queueId: queue.id,
        name: `Test Job ${i + 1}`,
        payload: { testData: i, durationMs: 200 },
        status: 'QUEUED',
        maxRetries: 3,
        priority: 10 - i,
      }
    }))
  );

  // 5. Start the worker process
  console.log('Starting Distributed Worker process in the background...');
  
  const workerProcess = spawn('npx', ['ts-node', 'worker/src/index.ts'], {
    shell: true,
    stdio: 'pipe'
  });

  workerProcess.stdout.on('data', (data) => {
    process.stdout.write(data.toString());
  });

  workerProcess.stderr.on('data', (data) => {
    process.stderr.write(data.toString());
  });

  // 6. Monitor job completion
  console.log('Waiting for jobs to be completed by the worker...');
  
  const interval = setInterval(async () => {
    const pendingJobs = await prisma.job.count({
      where: { status: { in: ['QUEUED', 'SCHEDULED', 'RUNNING', 'CLAIMED'] } }
    });
    const completedJobs = await prisma.job.count({
      where: { status: 'COMPLETED' }
    });
    const failedJobs = await prisma.job.count({
      where: { status: 'FAILED' }
    });

    console.log(`\n📊 Status Update: ${pendingJobs} Pending, ${completedJobs} Completed, ${failedJobs} Failed/DLQ.`);

    if (pendingJobs === 0) {
      console.log('All jobs processed successfully.');
      clearInterval(interval);
      workerProcess.kill('SIGINT');
      process.exit(0);
    }
  }, 3000);

  // Failsafe timeout
  setTimeout(() => {
    console.error('❌ Test timed out. Worker may not be processing jobs.');
    clearInterval(interval);
    workerProcess.kill('SIGINT');
    process.exit(1);
  }, 20000);
}

main().catch(console.error);
