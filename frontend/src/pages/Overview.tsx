import React from 'react';
import type { Job, ThroughputPoint } from '../types';

interface OverviewProps {
  jobs: Job[];
  hourlyThroughput: ThroughputPoint[];
  stats: {
    queued: number;
    running: number;
    completed: number;
    failed: number;
  };
}

export function Overview({ jobs, hourlyThroughput, stats }: OverviewProps) {
  const maxThroughput = Math.max(1, ...hourlyThroughput.map((point) => point.completed));

  return (
    <>
      <div className="panel-header">
        <h1 className="panel-title" style={{ fontSize: '2rem' }}>Dashboard Overview</h1>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Live Sync • 3s</span>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-title">Queued & Scheduled</div>
          <div className="stat-value">{stats.queued}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Active Running</div>
          <div className="stat-value">{stats.running}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Successfully Completed</div>
          <div className="stat-value">{stats.completed}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Total Failures</div>
          <div className="stat-value">{stats.failed}</div>
        </div>
      </div>

      <div className="data-panel">
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <h2 className="panel-title">Throughput Heatmap</h2>
        </div>
        <div className="heatmap-container">
          {Array.from({ length: 12 }).map((_, i) => {
            const hour = new Date(Date.now() - (11 - i) * 60 * 60 * 1000);
            const point = hourlyThroughput.find((item) => {
              const itemHour = new Date(item.hour);
              return itemHour.getFullYear() === hour.getFullYear()
                && itemHour.getMonth() === hour.getMonth()
                && itemHour.getDate() === hour.getDate()
                && itemHour.getHours() === hour.getHours();
            });
            const completed = point?.completed ?? 0;
            return (
              <div key={i} className="heatmap-bar-group">
                <div className="heatmap-bar" style={{ height: `${Math.max(8, (completed / maxThroughput) * 100)}%` }}></div>
                <div className="heatmap-label">{hour.getHours()}:00</div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
