# Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ OrganizationMember : "belongs to"
    Organization ||--o{ OrganizationMember : "has"
    Organization ||--o{ Project : "owns"
    Project ||--o{ Queue : "contains"
    Queue ||--o{ Job : "holds"
    Queue ||--o{ DeadLetterQueue : "has failed"
    Job ||--o{ JobExecution : "records"
    Job ||--o{ JobLog : "logs"
    Job ||--o| DeadLetterQueue : "may enter"
    Worker ||--o{ Job : "claims"
    Worker ||--o{ WorkerHeartbeat : "emits"

    User {
        String id PK
        String email UK
        String passwordHash
        DateTime createdAt
        DateTime updatedAt
    }

    Organization {
        String id PK
        String name
        DateTime createdAt
        DateTime updatedAt
    }

    OrganizationMember {
        String userId PK, FK
        String organizationId PK, FK
        OrgRole role
    }

    Project {
        String id PK
        String organizationId FK
        String name
        DateTime createdAt
        DateTime updatedAt
    }

    Queue {
        String id PK
        String projectId FK
        String name
        Int priority
        Int concurrencyLimit
        Boolean isPaused
        Json retryPolicy
        DateTime createdAt
        DateTime updatedAt
    }

    Job {
        String id PK
        String queueId FK
        String name
        Json payload
        JobStatus status
        Int priority
        Int maxRetries
        Int retryCount
        DateTime runAt
        DateTime claimedAt
        String claimedBy FK
        DateTime createdAt
        DateTime updatedAt
        DateTime completedAt
    }

    JobExecution {
        String id PK
        String jobId FK
        String workerId FK
        ExecutionStatus status
        String errorMessage
        DateTime startedAt
        DateTime completedAt
    }

    JobLog {
        String id PK
        String jobId FK
        JobLogLevel level
        String message
        Json metadata
        DateTime createdAt
    }

    Worker {
        String id PK
        Json queueIds
        WorkerStatus status
        DateTime lastHeartbeatAt
        DateTime createdAt
    }

    WorkerHeartbeat {
        String id PK
        String workerId FK
        DateTime timestamp
    }

    DeadLetterQueue {
        String id PK
        String jobId
        String queueId FK
        String failureReason
        DateTime failedAt
        Json payload
    }
```
