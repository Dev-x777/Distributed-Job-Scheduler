import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import type { Worker } from '../types';

interface WorkersProps {
  workers: Worker[];
}

export function Workers({ workers }: WorkersProps) {
  const activeWorkers = workers.filter(w => w.status === 'ONLINE').length;

  return (
    <div className="data-panel" style={{ flex: 1, background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}>
      <div className="panel-header">
        <h1 className="panel-title" style={{ fontSize: '2rem' }}>Worker Nodes</h1>
        <span style={{ color: 'var(--text-muted)' }}>{activeWorkers} / {workers.length} Nodes Active</span>
      </div>
      <div className="worker-grid">
        {workers.map(w => (
          <div key={w.id} className="worker-node">
            <div className={`node-ring ${w.status.toLowerCase()}`}>
              <div style={{ width: '8px', height: '8px', background: 'currentColor', borderRadius: '50%' }}></div>
            </div>
            <div className="node-info">
              <div className="node-id">{w.id.slice(0, 12)}...</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Last ping: {formatDistanceToNow(new Date(w.lastHeartbeatAt))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
