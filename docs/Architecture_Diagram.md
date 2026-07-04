# Architecture Diagram

```mermaid
graph TD
    subgraph Frontend [React + Vite Dashboard]
        UI[Web Dashboard]
    end

    subgraph BackendAPI [Node.js Express API]
        AuthRouter[Auth Routes]
        ProjectRouter[Project & Queue Routes]
        JobRouter[Job Ingestion Routes]
    end

    subgraph DistributedWorkers [Worker Fleet Node.js]
        Worker1[Worker Process 1]
        Worker2[Worker Process 2]
        WorkerN[Worker Process N]
        GhostRecovery[Ghost Job Recovery Task]
    end

    subgraph DatabaseLayer [PostgreSQL]
        Prisma[Prisma ORM Client]
        DB[(PostgreSQL Database)]
        
        Prisma --> DB
    end

    UI -- REST over HTTP --> BackendAPI
    BackendAPI -- WebSockets (Socket.io) --> UI
    BackendAPI --> Prisma
    
    Worker1 -- Polling SKIP LOCKED --> Prisma
    Worker2 -- Polling SKIP LOCKED --> Prisma
    WorkerN -- Polling SKIP LOCKED --> Prisma
    GhostRecovery --> Prisma
    
    Prisma -- pg_notify --> BackendAPI

    %% Explanations
    classDef highlight fill:#f9f,stroke:#333,stroke-width:2px;
    class DB highlight;
```

## System Components

1. **Frontend Dashboard**: A React Single Page Application (SPA) that communicates with the Backend API to visualize queues, jobs, and worker health. Receives real-time updates via WebSockets.
2. **Backend API**: An Express server responsible for authenticating users, managing multitenant resources (Projects, Queues), and handling high-throughput job ingestion. Propagates `pg_notify` events to the frontend via Socket.io.
3. **Distributed Workers**: Multiple independent Node.js processes. They do not talk to each other. They coordinate entirely through the database using atomic locks (`SKIP LOCKED`).
4. **PostgreSQL**: The central source of truth. Acts as both the persistent metadata store (Users, Orgs) and the volatile message broker (Jobs, Heartbeats). Issues `NOTIFY` events on job completion.
