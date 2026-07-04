# API Documentation

All API endpoints are prefixed with `/api` and return JSON. Endpoints (except `/auth`) require a Bearer token in the `Authorization` header.

## 1. Authentication

### `POST /api/auth/register`
Creates a new user.
- **Body**: `{ "email": "test@test.com", "password": "password123" }`
- **Response**: `201 Created` with `{ "id": "...", "email": "..." }`

### `POST /api/auth/login`
Authenticates a user.
- **Body**: `{ "email": "test@test.com", "password": "password123" }`
- **Response**: `200 OK` with `{ "token": "jwt_token_here", "user": { ... } }`

---

## 2. Organizations & Projects

### `POST /api/projects/organizations`
Creates an organization and assigns the user as ADMIN.
- **Body**: `{ "name": "My Org" }`
- **Response**: `201 Created`

### `GET /api/projects/organizations`
Lists all organizations the authenticated user belongs to.
- **Response**: `200 OK`

### `POST /api/projects`
Creates a new project within an organization.
- **Body**: `{ "name": "Data Pipeline", "organizationId": "..." }`
- **Response**: `201 Created`

### `GET /api/projects`
Lists all projects within the user's authorized organizations.
- **Response**: `200 OK`

---

## 3. Queues

### `POST /api/queues`
Creates a new queue.
- **Body**: 
  ```json
  {
    "name": "High Priority Emails",
    "projectId": "...",
    "priority": 10,
    "concurrencyLimit": 5,
    "retryPolicy": {
      "type": "EXPONENTIAL",
      "backoffBase": 2000
    }
  }
  ```
- **Response**: `201 Created`

### `GET /api/queues?projectId=...`
Lists queues for a project, including counts of pending jobs.

### `PATCH /api/queues/:id/pause`
Pauses job processing for this queue.

### `PATCH /api/queues/:id/resume`
Resumes job processing for this queue.

---

## 4. Jobs

### `POST /api/jobs`
Enqueues one or multiple jobs.
- **Body** (Single):
  ```json
  {
    "queueId": "...",
    "name": "Send Welcome Email",
    "payload": { "userId": "123" },
    "priority": 0,
    "maxRetries": 3,
    "idempotencyKey": "welcome-email-user-123",
    "runAt": "2026-07-04T12:00:00Z" 
  }
  ```
  *(Note: Omit `runAt` for immediate execution)*
- **Response**: `201 Created`

### `GET /api/jobs?queueId=...&status=QUEUED&page=1&limit=20`
Fetches a paginated list of jobs for a specific queue.
- **Response**: `200 OK`
  ```json
  {
    "data": [ ... ],
    "pagination": { "page": 1, "limit": 20, "total": 150, "totalPages": 8 }
  }
```

### `POST /api/jobs/scheduled`
Creates a recurring cron job definition.
- **Body**:
  ```json
  {
    "queueId": "...",
    "name": "Nightly Cleanup",
    "payload": { "retentionDays": 30 },
    "cronExpression": "0 2 * * *",
    "priority": 1,
    "maxRetries": 3
  }
  ```
- **Response**: `201 Created`

### `PATCH /api/jobs/:id/cancel`
Cancels a `QUEUED` or `SCHEDULED` job.

### `PATCH /api/jobs/:id/retry`
Requeues a `FAILED` job and resets retry metadata.

---

## 5. Dashboard

### `GET /api/dashboard`
Returns authenticated dashboard aggregates for queues the user can access. Includes real-time statistics by performing efficient index-backed queries scoped by RBAC.
- **Response**: `200 OK` with `{ jobs, workers, dlq, executions, queues, projects, stats, hourlyThroughput }`
