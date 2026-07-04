import React, { useState } from 'react';
import axios from 'axios';
import { X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import type { Job, JobStatus, Queue } from '../types';

interface JobExplorerProps {
  jobs: Job[];
  queues: Queue[];
  token: string | null;
  fetchData: () => void;
  API_BASE: string;
}

function StatusBadge({ status }: { status: string }) {
  const lower = status.toLowerCase();
  return (
    <span className={`neon-badge neon-${lower}`}>
      <span className="neon-dot"></span>
      {status}
    </span>
  );
}

export function JobExplorer({ jobs, queues, token, fetchData, API_BASE }: JobExplorerProps) {
  const [jobFilter, setJobFilter] = useState<JobStatus | 'ALL'>('ALL');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newJobName, setNewJobName] = useState('');
  const [newJobQueue, setNewJobQueue] = useState('');
  const [newJobPriority, setNewJobPriority] = useState('0');

  const [jobType, setJobType] = useState<'IMMEDIATE' | 'SCHEDULED' | 'RECURRING'>('IMMEDIATE');
  const [runAt, setRunAt] = useState('');
  const [cronExpression, setCronExpression] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [dependencies, setDependencies] = useState<string[]>([]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newJobQueue || !newJobName) return;
    
    try {
      const payload = { source: 'dashboard' };
      const priority = parseInt(newJobPriority, 10);
      
      if (jobType === 'RECURRING') {
        if (!cronExpression) return alert('Cron expression is required');
        await axios.post(`${API_BASE}/jobs/scheduled`, {
          queueId: newJobQueue,
          name: newJobName,
          priority,
          payload,
          cronExpression
        }, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        const body: any = {
          queueId: newJobQueue,
          name: newJobName,
          priority,
          payload,
          webhookUrl: webhookUrl || undefined,
          dependencies: dependencies.length > 0 ? dependencies : undefined,
        };
        if (jobType === 'SCHEDULED' && runAt) {
          body.runAt = new Date(runAt).toISOString();
        }
        await axios.post(`${API_BASE}/jobs`, body, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      
      setIsCreateModalOpen(false);
      setNewJobName('');
      setRunAt('');
      setCronExpression('');
      setWebhookUrl('');
      setDependencies([]);
      fetchData();
    } catch (err) {
      alert('Failed to create job');
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (!token) return;
    try {
      await axios.patch(`${API_BASE}/jobs/${jobId}/cancel`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
    } catch (err) {
      alert('Failed to cancel job');
    }
  };

  const handleSimulateLoad = async () => {
    if (!token) return;
    const defaultQueue = queues[0];
    if (!defaultQueue) {
      alert('Please create a queue first before simulating load.');
      return;
    }

    const confirm = window.confirm(`Simulate 100 jobs in queue "${defaultQueue.name}"?`);
    if (!confirm) return;

    try {
      const loadJobs = Array.from({ length: 100 }).map((_, i) => ({
        queueId: defaultQueue.id,
        name: `Simulated Load Job #${Math.floor(Math.random() * 10000)}`,
        priority: Math.random() > 0.8 ? 5 : 0,
        payload: { durationMs: Math.floor(Math.random() * 800) + 200 }
      }));

      await axios.post(`${API_BASE}/jobs`, loadJobs, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
      alert('100 jobs successfully queued! Watch the throughput graph and workers go to work.');
    } catch (err) {
      alert('Failed to simulate load. Try a smaller batch.');
    }
  };

  return (
    <>
      <div className="data-panel" style={{ flex: 1 }}>
        <div className="panel-header">
          <h1 className="panel-title">Job Explorer</h1>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <button className="btn btn-outline" style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }} onClick={handleSimulateLoad}>⚡ Simulate Load (100 Jobs)</button>
            <button className="btn btn-primary" onClick={() => setIsCreateModalOpen(true)}>+ Create Job</button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {(['ALL', 'QUEUED', 'SCHEDULED', 'RUNNING', 'COMPLETED', 'FAILED'] as const).map(t => (
            <button 
              key={t}
              className={`btn ${jobFilter === t ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setJobFilter(t)}
            >
              {t} <span style={{ opacity: 0.7 }}>({t === 'ALL' ? jobs.length : jobs.filter(j => j.status === t).length})</span>
            </button>
          ))}
        </div>

        <div className="data-table-wrapper">
          <table className="data-table">
          <thead>
            <tr>
              <th>Job ID</th>
              <th>Name</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Retries</th>
              <th>Age</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.filter(j => jobFilter === 'ALL' || j.status === jobFilter).map(job => (
              <tr key={job.id}>
                <td className="mono">{job.id.slice(0, 8)}</td>
                <td>{job.name}</td>
                <td><StatusBadge status={job.status} /></td>
                <td>{job.priority}</td>
                <td>{job.retryCount}/{job.maxRetries}</td>
                <td>{formatDistanceToNow(new Date(job.createdAt))}</td>
                <td>
                  {['QUEUED', 'SCHEDULED'].includes(job.status) && (
                    <button 
                      className="btn btn-outline" 
                      style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                      onClick={() => handleCancelJob(job.id)}
                    >
                      Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {jobs.length === 0 && <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No jobs found in this state.</div>}
      </div>

      {/* Create Job Modal */}
      {isCreateModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.8)', display: 'flex',
          justifyContent: 'center', alignItems: 'center', zIndex: 100,
          backdropFilter: 'blur(8px)'
        }}>
          <div className="data-panel" style={{ width: '450px', margin: 0, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', display: 'flex' }}>
              <h2 className="panel-title">Enqueue Job</h2>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            <form onSubmit={handleCreateJob}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Target Queue</label>
                <select 
                  value={newJobQueue} 
                  onChange={e => setNewJobQueue(e.target.value)}
                  required
                >
                  <option value="">Select a queue...</option>
                  {queues.map(q => (
                    <option key={q.id} value={q.id}>{q.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Job Name</label>
                <input 
                  type="text" 
                  value={newJobName}
                  onChange={e => setNewJobName(e.target.value)}
                  placeholder="e.g. Process Image Batch"
                  required
                />
              </div>
              
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Job Type</label>
                <select value={jobType} onChange={e => setJobType(e.target.value as any)}>
                  <option value="IMMEDIATE">Immediate</option>
                  <option value="SCHEDULED">Scheduled (Delayed)</option>
                  <option value="RECURRING">Recurring (Cron)</option>
                </select>
              </div>

              {jobType === 'SCHEDULED' && (
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Run At (Date & Time)</label>
                  <input 
                    type="datetime-local" 
                    value={runAt}
                    onChange={e => setRunAt(e.target.value)}
                    required
                  />
                </div>
              )}

              {jobType === 'RECURRING' && (
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Cron Expression</label>
                  <input 
                    type="text" 
                    placeholder="e.g. */5 * * * *"
                    value={cronExpression}
                    onChange={e => setCronExpression(e.target.value)}
                    required
                  />
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Note: Creates a ScheduledJob entry in the database.
                  </div>
                </div>
              )}

              {jobType !== 'RECURRING' && (
                <>
                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Dependencies (Optional)</label>
                    <select 
                      multiple 
                      value={dependencies} 
                      onChange={e => setDependencies(Array.from(e.target.selectedOptions, option => option.value))}
                      style={{ height: '80px' }}
                    >
                      {jobs.map(j => (
                        <option key={j.id} value={j.id}>{j.name} ({j.status})</option>
                      ))}
                    </select>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Hold Ctrl/Cmd to select multiple. Job will wait until these complete.
                    </div>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Webhook URL (Optional)</label>
                    <input 
                      type="url" 
                      placeholder="https://yourapi.com/webhook"
                      value={webhookUrl}
                      onChange={e => setWebhookUrl(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div style={{ marginBottom: '2rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Priority (0-10)</label>
                <input 
                  type="number" 
                  min="0" max="10"
                  value={newJobPriority}
                  onChange={e => setNewJobPriority(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-outline" onClick={() => setIsCreateModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Enqueue Job</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
