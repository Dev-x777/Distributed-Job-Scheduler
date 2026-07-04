import React from 'react';
import axios from 'axios';
import { formatDistanceToNow } from 'date-fns';
import type { DLQEntry } from '../types';

interface DeadLettersProps {
  dlq: DLQEntry[];
  token: string | null;
  fetchData: () => void;
  API_BASE: string;
}

export function DeadLetters({ dlq, token, fetchData, API_BASE }: DeadLettersProps) {
  const [aiSummary, setAiSummary] = React.useState<{ summary: string; recommendation: string } | null>(null);
  const [isSummarizing, setIsSummarizing] = React.useState(false);

  const handleRetryJob = async (jobId: string) => {
    if (!token) return;
    try {
      await axios.patch(`${API_BASE}/jobs/${jobId}/retry`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
    } catch (err) {
      alert('Failed to retry job');
    }
  };

  const handleAISummary = async (dlqId: string) => {
    if (!token) return;
    setIsSummarizing(true);
    setAiSummary(null);
    try {
      const res = await axios.get(`${API_BASE}/dlq/${dlqId}/ai-summary`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAiSummary(res.data);
    } catch (err) {
      alert('Failed to generate AI summary');
    } finally {
      setIsSummarizing(false);
    }
  };

  return (
    <div className="data-panel" style={{ flex: 1 }}>
      <h1 className="panel-title" style={{ marginBottom: '2rem' }}>Dead Letter Queue</h1>
      {dlq.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Archive is clean. No dead letters.</div>
      ) : (
        <div className="data-table-wrapper">
          <table className="data-table">
          <thead>
            <tr>
              <th>Job ID</th>
              <th>Fatal Reason</th>
              <th>Failed At</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {dlq.map(d => (
              <tr key={d.id}>
                <td className="mono" style={{ color: 'var(--neon-error)' }}>{d.jobId.slice(0, 8)}</td>
                <td>{d.failureReason}</td>
                <td>{formatDistanceToNow(new Date(d.failedAt))}</td>
                <td>
                   <button 
                    className="btn btn-outline" 
                    style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem', marginRight: '0.5rem' }}
                    onClick={() => handleRetryJob(d.jobId)}
                  >
                    Retry
                  </button>
                  <button 
                    className="btn btn-primary" 
                    style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}
                    onClick={() => handleAISummary(d.id)}
                    disabled={isSummarizing}
                  >
                    🤖 AI Summary
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {aiSummary && (
        <div style={{ marginTop: '2rem', padding: '1.5rem', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid var(--accent-primary)', borderRadius: '8px' }}>
          <h3 style={{ color: 'var(--accent-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            🤖 AI Analysis Report
          </h3>
          <p style={{ marginBottom: '0.5rem' }}><strong>Summary:</strong> {aiSummary.summary}</p>
          <p><strong>Recommendation:</strong> {aiSummary.recommendation}</p>
          <button className="btn btn-outline" style={{ marginTop: '1rem' }} onClick={() => setAiSummary(null)}>Dismiss</button>
        </div>
      )}
    </div>
  );
}
