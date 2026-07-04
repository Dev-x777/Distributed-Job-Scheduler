import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import projectRoutes from './routes/projects';
import queueRoutes from './routes/queues';
import jobRoutes from './routes/jobs';
import dashboardRoutes from './routes/dashboard';
import dlqRoutes from './routes/dlq';
import { rateLimiter } from './middleware/rateLimiter';

dotenv.config({ path: '../../.env' }); // Load from root

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(rateLimiter); // Apply rate limiting to all routes

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/queues', queueRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/dlq', dlqRoutes);

// Healthcheck
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// Global Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

import http from 'http';
import { Server } from 'socket.io';
import { Client } from 'pg';

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

io.on('connection', (socket) => {
  console.log(`WebSocket connected: ${socket.id}`);
  socket.on('disconnect', () => {
    console.log(`WebSocket disconnected: ${socket.id}`);
  });
});

// Setup PG Listener for WebSockets
const pgClient = new Client({ connectionString: process.env.DATABASE_URL });
pgClient.connect().then(() => {
  pgClient.query('LISTEN job_updates');
  pgClient.on('notification', (msg) => {
    io.emit('job_updated', { jobId: msg.payload });
  });
  console.log('PostgreSQL LISTEN ready on job_updates channel');
}).catch(console.error);

server.listen(port, () => {
  console.log(`API Server running on port ${port}`);
});
