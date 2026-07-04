import React from 'react';
import type { ExecutionLog } from '../types';

interface ExecutionsProps {
  executions: ExecutionLog[];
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

export function Executions({ executions }: ExecutionsProps) {
  return (
    <div className="data-panel" style={{ flex: 1 }}>
      <h1 className="panel-title" style={{ marginBottom: '2rem' }}>Execution Logs</h1>
      <div className="data-table-wrapper">
        <table className="data-table">
        <thead>
          <tr>
            <th>Execution ID</th>
            <th>Job ID</th>
            <th>Node ID</th>
            <th>Result</th>
            <th>Duration</th>
          </tr>
        </thead>
        <tbody>
          {executions.map(ex => {
            const duration = ex.completedAt ? 
              ((new Date(ex.completedAt).getTime() - new Date(ex.startedAt).getTime()) / 1000).toFixed(1) + 's' 
              : '—';
            return (
              <tr key={ex.id}>
                <td className="mono">{ex.id.slice(0, 8)}</td>
                <td className="mono">{ex.jobId.slice(0, 8)}</td>
                <td className="mono">{ex.workerId.slice(0, 8)}</td>
                <td><StatusBadge status={ex.status} /></td>
                <td className="mono">{duration}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  </div>
  );
}
