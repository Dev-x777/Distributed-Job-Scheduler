# Distributed Job Scheduler

A distributed job scheduling platform built with Node.js, TypeScript, and React. It executes asynchronous background jobs across multiple worker nodes using atomic database-level locking, configurable retry policies, and a Dead Letter Queue for failures.

## Architecture Overview

```
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│   React SPA  │────▶│  Express API │────▶│    PostgreSQL     │
│  (Vite, CSS) │     │  (REST+Auth) │     │  (Source of Truth)│
└──────────────┘     └──────────────┘     └────────┬─────────┘
                                                   │
                     ┌──────────────┐              │
                     │  Worker N    │◀─────────────┘
                     │  (Polling)   │  FOR UPDATE SKIP LOCKED
                     └──────────────┘
```

Workers coordinate exclusively through the database — there is no message broker. Each worker atomically claims jobs using `SELECT ... FOR UPDATE SKIP LOCKED` inside a serializable transaction, which prevents duplicate execution without any external locking service.

## Tech Stack

| Layer      | Technology                          |
|------------|-------------------------------------|
| Runtime    | Node.js 22 + TypeScript 5           |
| API        | Express.js with Zod validation      |
| ORM        | Prisma 5                            |
| Database   | PostgreSQL 15                       |
| Frontend   | React 19 + Vite 7, Vanilla CSS      |
| Auth       | JWT (jsonwebtoken + bcryptjs)        |
| Testing    | Node.js native test runner, Supertest|
| Containers | Docker Compose                      |

## Project Structure

```
DistributedJobScheduler/
├── api/                    # Express REST API
│   └── src/
│       ├── index.ts        # Server entry, middleware chain
│       ├── middleware/      # auth.ts, rateLimiter.ts
│       └── routes/         # auth, projects, queues, jobs
├── worker/                 # Autonomous background worker
│   └── src/
│       ├── index.ts        # Polling loop, heartbeat, ghost recovery
│       └── utils.test.ts   # Backoff calculation unit tests
├── frontend/               # React dashboard (Vite)
│   └── src/
│       ├── App.tsx          # 6-page SPA with sidebar navigation
│       └── index.css        # 600+ line custom design system
├── shared/                 # Shared Prisma schema
│   └── prisma/
│       └── schema.prisma   # Full relational schema
├── docs/                   # Documentation
│   ├── Architecture_Diagram.md
│   ├── ER_Diagram.md
│   ├── Database_Design.md
│   ├── API_Documentation.md
│   └── Design_Decisions.md
├── tests/                  # Integration tests
│   └── api.test.ts         # Supertest API route tests
├── docker-compose.yml      # PostgreSQL container
├── .env                    # Environment variables
└── package.json            # Monorepo workspace config
```

## Quick Start

### Prerequisites
- Node.js >= 18
- PostgreSQL 15+ (or Docker)

### 1. Clone and Install
```bash
git clone <repo-url>
cd DistributedJobScheduler
npm install
```

### 2. Start the Database
```bash
# Option A: Docker (recommended)
docker compose up -d

# Option B: Local PostgreSQL
# Update .env with your credentials
```

### 3. Push the Schema
```bash
npx prisma db push --schema=shared/prisma/schema.prisma
npx prisma generate --schema=shared/prisma/schema.prisma
```

### 4. Run the Services
```bash
# Terminal 1: API Server (port 3000)
npx ts-node api/src/index.ts

# Terminal 2: Worker Node (start multiple for distributed processing)
npx ts-node worker/src/index.ts

# Terminal 3: Frontend Dashboard (port 5173)
cd frontend && npm run dev
```

### 5. Run Tests
```bash
# Unit tests (backoff calculations)
node --test -r ts-node/register worker/src/utils.test.ts

# Integration tests (API routes)
node --test -r ts-node/register tests/api.test.ts

# End-to-end live test
npx ts-node test_live.ts
```

## Key Features

- **Multi-tenant**: Organizations → Projects → Queues → Jobs hierarchy
- **Atomic Job Claiming**: `FOR UPDATE SKIP LOCKED` prevents duplicate execution
- **Per-Queue Concurrency**: Worker claim SQL enforces queue concurrency limits atomically
- **Configurable Retries**: Fixed, Linear, and Exponential backoff strategies
- **Dead Letter Queue**: Permanently failed jobs are preserved for inspection
- **Ghost Job Recovery**: Detects dead workers and automatically requeues their jobs
- **Graceful Shutdown**: Workers mark themselves offline and stop accepting work
- **Cron/Recurring Jobs**: Schedule jobs with standard cron expressions
- **Rate Limiting**: Token-bucket middleware protects the API
- **WebSockets via pg_notify**: Real-time push updates from Postgres to React dashboard without polling
- **Role-Based Access Control**: Strict multi-tenant isolation ensures users only see queues in their Organizations
- **Authenticated Web Dashboard**: 7-page SPA with live stats, project management, job explorer, worker monitoring, execution logs, DLQ viewer, and queue management

## API Endpoints

See [docs/API_Documentation.md](docs/API_Documentation.md) for the full reference.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a user |
| POST | `/api/auth/login` | Authenticate and get JWT |
| POST | `/api/projects/organizations` | Create an organization |
| POST | `/api/projects` | Create a project |
| POST | `/api/queues` | Create a queue with retry config |
| PATCH | `/api/queues/:id/pause` | Pause a queue |
| PATCH | `/api/queues/:id/resume` | Resume a queue |
| POST | `/api/jobs` | Create one or batch jobs |
| GET | `/api/jobs` | List jobs (paginated, filterable) |
| PATCH | `/api/jobs/:id/cancel` | Cancel a pending job |
| PATCH | `/api/jobs/:id/retry` | Retry a failed job |
| GET | `/api/dashboard` | Authenticated dashboard aggregate data |
| GET | `/health` | Healthcheck |

## License

MIT
