import React, { useState } from 'react';
import axios from 'axios';
import { X, Play, Pause, Plus } from 'lucide-react';
import type { Queue, Project } from '../types';
import { formatDistanceToNow } from 'date-fns';

interface QueuesProps {
  queues: Queue[];
  projects: Project[];
  token: string | null;
  fetchData: () => void;
  API_BASE: string;
}

export function Queues({ queues, projects, token, fetchData, API_BASE }: QueuesProps) {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newQueueName, setNewQueueName] = useState('');
  const [newQueueConcurrency, setNewQueueConcurrency] = useState('10');
  const [newQueueRetryPolicy, setNewQueueRetryPolicy] = useState('EXPONENTIAL');
  const [newQueueBackoff, setNewQueueBackoff] = useState('1000');
  const [newQueueProjectId, setNewQueueProjectId] = useState(projects.length > 0 ? projects[0].id : '');

  const handleCreateQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newQueueName || !newQueueProjectId) return;

    try {
      await axios.post(`${API_BASE}/queues`, {
        name: newQueueName,
        projectId: newQueueProjectId,
        concurrencyLimit: parseInt(newQueueConcurrency, 10),
        retryPolicy: {
          type: newQueueRetryPolicy,
          backoffBase: parseInt(newQueueBackoff, 10)
        }
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsCreateModalOpen(false);
      setNewQueueName('');
      fetchData();
    } catch (err) {
      alert('Failed to create queue.');
    }
  };

  const handleTogglePause = async (queueId: string, isPaused: boolean) => {
    if (!token) return;
    try {
      const action = isPaused ? 'resume' : 'pause';
      await axios.patch(`${API_BASE}/queues/${queueId}/${action}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
    } catch (err) {
      alert(`Failed to ${isPaused ? 'resume' : 'pause'} queue.`);
    }
  };

  return (
    <>
      <div className="data-panel" style={{ flex: 1 }}>
        <div className="panel-header">
          <h1 className="panel-title">Queue Management</h1>
          <button className="btn btn-primary" onClick={() => setIsCreateModalOpen(true)}>
            <Plus size={18} style={{ marginRight: '0.5rem' }} />
            Create Queue
          </button>
        </div>

        <div className="data-table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Queue Name</th>
                <th>Project</th>
                <th>Status</th>
                <th>Concurrency</th>
                <th>Retry Policy</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {queues.map(queue => (
                <tr key={queue.id}>
                  <td><strong>{queue.name}</strong></td>
                  <td>{queue.project?.name} <span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>({queue.project?.organization?.name})</span></td>
                  <td>
                    {queue.isPaused ? (
                      <span className="neon-badge neon-paused"><span className="neon-dot"></span>PAUSED</span>
                    ) : (
                      <span className="neon-badge neon-running"><span className="neon-dot"></span>ACTIVE</span>
                    )}
                  </td>
                  <td>{queue.concurrencyLimit}</td>
                  <td>{queue.retryPolicy?.type} ({queue.retryPolicy?.backoffBase}ms)</td>
                  <td>{formatDistanceToNow(new Date(queue.createdAt))} ago</td>
                  <td>
                    <button 
                      className="btn btn-outline" 
                      style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                      onClick={() => handleTogglePause(queue.id, queue.isPaused)}
                    >
                      {queue.isPaused ? <Play size={14} /> : <Pause size={14} />}
                      {queue.isPaused ? 'Resume' : 'Pause'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {queues.length === 0 && <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No queues found.</div>}
      </div>

      {isCreateModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.8)', display: 'flex',
          justifyContent: 'center', alignItems: 'center', zIndex: 100,
          backdropFilter: 'blur(8px)'
        }}>
          <div className="data-panel" style={{ width: '400px', margin: 0 }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', display: 'flex' }}>
              <h2 className="panel-title">Create Queue</h2>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            <form onSubmit={handleCreateQueue}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Project</label>
                <select 
                  value={newQueueProjectId} 
                  onChange={e => setNewQueueProjectId(e.target.value)}
                  required
                >
                  <option value="" disabled>Select a Project</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.organization?.name})</option>
                  ))}
                </select>
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Queue Name</label>
                <input 
                  type="text" 
                  value={newQueueName}
                  onChange={e => setNewQueueName(e.target.value)}
                  placeholder="e.g. Email Queue"
                  required
                />
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Concurrency Limit</label>
                <input 
                  type="number" 
                  min="1" max="1000"
                  value={newQueueConcurrency}
                  onChange={e => setNewQueueConcurrency(e.target.value)}
                  required
                />
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Retry Strategy</label>
                <select 
                  value={newQueueRetryPolicy} 
                  onChange={e => setNewQueueRetryPolicy(e.target.value)}
                  required
                >
                  <option value="EXPONENTIAL">Exponential Backoff</option>
                  <option value="LINEAR">Linear Backoff</option>
                  <option value="FIXED">Fixed Delay</option>
                </select>
              </div>
              <div style={{ marginBottom: '2rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Backoff Base (ms)</label>
                <input 
                  type="number" 
                  min="100"
                  value={newQueueBackoff}
                  onChange={e => setNewQueueBackoff(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-outline" onClick={() => setIsCreateModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Queue</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
