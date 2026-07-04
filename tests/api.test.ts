import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const API = 'http://localhost:3000';

let authToken = '';
let testOrgId = '';
let testProjectId = '';
let testQueueId = '';
let testJobId = '';
let secondAuthToken = '';

describe('API Integration Tests', () => {

  before(async () => {
    // Clean up test data
    await prisma.jobLog.deleteMany({});
    await prisma.jobExecution.deleteMany({});
    await prisma.deadLetterQueue.deleteMany({});
    await prisma.scheduledJob.deleteMany({});
    await prisma.job.deleteMany({});
    await prisma.queue.deleteMany({});
    await prisma.project.deleteMany({});
    await prisma.organizationMember.deleteMany({});
    await prisma.organization.deleteMany({});
    await prisma.workerHeartbeat.deleteMany({});
    await prisma.worker.deleteMany({});
    await prisma.user.deleteMany({});
  });

  after(async () => {
    await prisma.$disconnect();
  });

  // ─── Auth Routes ────────────────────────────────────────────────────────────

  it('POST /api/auth/register — should register a new user', async () => {
    const res = await fetch(`${API}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@integration.com', password: 'securepassword123' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.ok(body.id);
    assert.equal(body.email, 'test@integration.com');
  });

  it('POST /api/auth/register — should reject duplicate email', async () => {
    const res = await fetch(`${API}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@integration.com', password: 'securepassword123' }),
    });
    // Prisma throws on unique constraint, API should return an error status
    assert.ok(res.status >= 400);
  });

  it('POST /api/auth/login — should return JWT token', async () => {
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@integration.com', password: 'securepassword123' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.ok(body.token);
    authToken = body.token;
  });

  it('POST /api/auth/login — should reject wrong password', async () => {
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@integration.com', password: 'wrongpassword' }),
    });
    assert.equal(res.status, 401);
  });

  it('POST /api/auth/register — should create an isolated second user', async () => {
    const register = await fetch(`${API}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'second@integration.com', password: 'securepassword123' }),
    });
    assert.equal(register.status, 201);

    const login = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'second@integration.com', password: 'securepassword123' }),
    });
    assert.equal(login.status, 200);
    const body = await login.json() as any;
    secondAuthToken = body.token;
  });

  // ─── Project Routes ─────────────────────────────────────────────────────────

  it('POST /api/projects/organizations — should create an organization', async () => {
    const res = await fetch(`${API}/api/projects/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ name: 'Test Organization' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.ok(body.id);
    testOrgId = body.id;
  });

  it('POST /api/projects — should create a project', async () => {
    const res = await fetch(`${API}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ name: 'Test Project', organizationId: testOrgId }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.ok(body.id);
    testProjectId = body.id;
  });

  // ─── Queue Routes ───────────────────────────────────────────────────────────

  it('POST /api/queues — should create a queue with retry policy', async () => {
    const res = await fetch(`${API}/api/queues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        name: 'Integration Test Queue',
        projectId: testProjectId,
        priority: 5,
        concurrencyLimit: 3,
        retryPolicy: { type: 'EXPONENTIAL', backoffBase: 500 },
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.ok(body.id);
    assert.equal(body.name, 'Integration Test Queue');
    testQueueId = body.id;
  });

  it('PATCH /api/queues/:id/pause — should pause a queue', async () => {
    const res = await fetch(`${API}/api/queues/${testQueueId}/pause`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.equal(body.isPaused, true);
  });

  it('PATCH /api/queues/:id/resume — should resume a queue', async () => {
    const res = await fetch(`${API}/api/queues/${testQueueId}/resume`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.equal(body.isPaused, false);
  });

  it('GET /api/queues — should reject cross-user project access', async () => {
    const res = await fetch(`${API}/api/queues?projectId=${testProjectId}`, {
      headers: { Authorization: `Bearer ${secondAuthToken}` },
    });
    assert.equal(res.status, 403);
  });

  // ─── Job Routes ─────────────────────────────────────────────────────────────

  it('POST /api/jobs — should create a single job', async () => {
    const res = await fetch(`${API}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        queueId: testQueueId,
        name: 'Test Job Single',
        payload: { action: 'test' },
        priority: 10,
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.ok(body.id);
    assert.equal(body.status, 'QUEUED');
    testJobId = body.id;
  });

  it('POST /api/jobs — should deduplicate idempotency keys', async () => {
    const idempotencyKey = 'integration-idempotent-job-1';
    const payload = {
      queueId: testQueueId,
      name: 'Idempotent Job',
      payload: { action: 'dedupe' },
      idempotencyKey,
    };

    const first = await fetch(`${API}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(payload),
    });
    assert.equal(first.status, 201);
    const firstBody = await first.json() as any;

    const second = await fetch(`${API}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(payload),
    });
    assert.equal(second.status, 201);
    const secondBody = await second.json() as any;
    assert.equal(secondBody.id, firstBody.id);
  });

  it('POST /api/jobs — should create batch jobs', async () => {
    const res = await fetch(`${API}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify([
        { queueId: testQueueId, name: 'Batch Job 1', payload: {}, priority: 1 },
        { queueId: testQueueId, name: 'Batch Job 2', payload: {}, priority: 2 },
      ]),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.equal(body.length, 2);
  });

  it('POST /api/jobs — should create a delayed job', async () => {
    const futureDate = new Date(Date.now() + 3600000).toISOString();
    const res = await fetch(`${API}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        queueId: testQueueId,
        name: 'Delayed Job',
        payload: {},
        runAt: futureDate,
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.equal(body.status, 'SCHEDULED');
  });

  it('POST /api/jobs/scheduled — should create a recurring cron job', async () => {
    const res = await fetch(`${API}/api/jobs/scheduled`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        queueId: testQueueId,
        name: 'Recurring Cleanup',
        payload: { action: 'cleanup' },
        cronExpression: '*/5 * * * *',
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json() as any;
    assert.equal(body.cronExpression, '*/5 * * * *');
  });

  it('GET /api/jobs — should return paginated results', async () => {
    const res = await fetch(`${API}/api/jobs?queueId=${testQueueId}&page=1&limit=2`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.ok(body.data);
    assert.ok(body.pagination);
    assert.equal(body.pagination.limit, 2);
    assert.ok(body.pagination.total >= 4);
  });

  it('GET /api/jobs — should filter by status', async () => {
    const res = await fetch(`${API}/api/jobs?queueId=${testQueueId}&status=QUEUED`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    for (const job of body.data) {
      assert.equal(job.status, 'QUEUED');
    }
  });

  it('GET /api/jobs — should reject invalid status filters', async () => {
    const res = await fetch(`${API}/api/jobs?queueId=${testQueueId}&status=BOGUS`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 400);
  });

  it('GET /api/jobs — should reject cross-user queue access', async () => {
    const res = await fetch(`${API}/api/jobs?queueId=${testQueueId}`, {
      headers: { Authorization: `Bearer ${secondAuthToken}` },
    });
    assert.equal(res.status, 403);
  });

  it('PATCH /api/jobs/:id/cancel — should cancel a queued job', async () => {
    const res = await fetch(`${API}/api/jobs/${testJobId}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.equal(body.status, 'CANCELLED');
  });

  it('PATCH /api/jobs/:id/cancel — should reject cancelling a non-queued job', async () => {
    const res = await fetch(`${API}/api/jobs/${testJobId}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 409);
  });

  // ─── Healthcheck ────────────────────────────────────────────────────────────

  it('GET /health — should return ok', async () => {
    const res = await fetch(`${API}/health`);
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.equal(body.status, 'ok');
  });

  it('GET /api/dashboard — should return authenticated dashboard data', async () => {
    const res = await fetch(`${API}/api/dashboard`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    assert.ok(Array.isArray(body.jobs));
    assert.ok(Array.isArray(body.queues));
    assert.ok(Array.isArray(body.hourlyThroughput));
  });

  // ─── Auth Guard ─────────────────────────────────────────────────────────────

  it('GET /api/jobs — should reject unauthenticated requests', async () => {
    const res = await fetch(`${API}/api/jobs?queueId=${testQueueId}`);
    assert.equal(res.status, 401);
  });
});
