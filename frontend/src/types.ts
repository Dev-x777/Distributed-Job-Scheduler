export type JobStatus = 'QUEUED' | 'SCHEDULED' | 'CLAIMED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface Job {
  id: string;
  name: string;
  queueId: string;
  status: JobStatus;
  priority: number;
  retryCount: number;
  maxRetries: number;
  claimedBy: string | null;
  createdAt: string;
}

export interface Worker {
  id: string;
  status: 'ONLINE' | 'OFFLINE';
  lastHeartbeatAt: string;
}

export interface DLQEntry {
  id: string;
  jobId: string;
  failureReason: string;
  failedAt: string;
}

export interface ExecutionLog {
  id: string;
  jobId: string;
  workerId: string;
  status: string;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface Queue {
  id: string;
  name: string;
  projectId: string;
  project?: {
    id: string;
    name: string;
    organization: {
      name: string;
    };
  };
  _count?: {
    jobs: number;
  };
}

export interface ThroughputPoint {
  hour: string;
  completed: number;
}

export interface DashboardData {
  jobs: Job[];
  workers: Worker[];
  dlq: DLQEntry[];
  executions: ExecutionLog[];
  queues: Queue[];
  projects: Project[];
  stats: {
    queued: number;
    running: number;
    completed: number;
    failed: number;
  };
  hourlyThroughput: ThroughputPoint[];
}

export interface Organization {
  id: string;
  name: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  organizationId: string;
  createdAt: string;
  _count?: {
    queues: number;
  };
}
