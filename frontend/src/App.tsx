import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { LogIn } from 'lucide-react';
import './index.css';

import type { DashboardData } from './types';
import { Sidebar } from './components/Sidebar';
import { Overview } from './pages/Overview';
import { JobExplorer } from './pages/JobExplorer';
import { Queues } from './pages/Queues';
import { Workers } from './pages/Workers';
import { DeadLetters } from './pages/DeadLetters';
import { Executions } from './pages/Executions';
import { Projects } from './pages/Projects';

const API_BASE = 'http://localhost:3000/api';

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [activePage, setActivePage] = useState('overview');
  
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('scheduler_token'));
  const [userEmail, setUserEmail] = useState<string | null>(() => localStorage.getItem('scheduler_user_email'));
  
  // Auth Form State
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const fetchData = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else if (res.status === 401) {
        handleLogout();
      }
    } catch (err) {}
  };

  useEffect(() => {
    if (!token) return;
    fetchData();
    
    // Fallback to polling for metrics, but mostly rely on WebSockets for instant updates
    const interval = setInterval(fetchData, 10000);
    
    import('socket.io-client').then(({ io }) => {
      const socket = io('http://localhost:3000');
      socket.on('job_updated', () => {
        fetchData();
      });
      return () => {
        socket.disconnect();
        clearInterval(interval);
      };
    });
    
    return () => clearInterval(interval);
  }, [token]);

  const handleLogout = () => {
    localStorage.removeItem('scheduler_token');
    localStorage.removeItem('scheduler_user_email');
    setToken(null);
    setUserEmail(null);
    setData(null);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthLoading(true);
    try {
      if (isRegisterMode) {
        await axios.post(`${API_BASE}/auth/register`, {
          email: authEmail,
          password: authPassword
        });
      }
      
      const res = await axios.post(`${API_BASE}/auth/login`, {
        email: authEmail,
        password: authPassword
      });
      setToken(res.data.token);
      setUserEmail(res.data.user.email);
      localStorage.setItem('scheduler_token', res.data.token);
      localStorage.setItem('scheduler_user_email', res.data.user.email);
    } catch (err: any) {
      setAuthError(err.response?.data?.error || 'Authentication failed');
    } finally {
      setIsAuthLoading(false);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="loader-orb"></div>
        <h2 style={{ marginLeft: '1.5rem', fontWeight: 300, letterSpacing: '2px' }}>INITIALIZING SYSTEM...</h2>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="data-panel" style={{ width: '400px', margin: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div className="brand-orb" style={{ width: '32px', height: '32px', margin: '0 auto 1rem' }}></div>
            <h2 className="panel-title" style={{ fontSize: '1.5rem' }}>Job Scheduler</h2>
            <p style={{ color: 'var(--text-muted)' }}>Sign in to manage system</p>
          </div>
          
          <form onSubmit={handleAuth}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Email</label>
              <input 
                type="email" 
                value={authEmail}
                onChange={e => setAuthEmail(e.target.value)}
                placeholder="admin@example.com"
                required
              />
            </div>
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Password</label>
              <input 
                type="password" 
                value={authPassword}
                onChange={e => setAuthPassword(e.target.value)}
                required
              />
            </div>
            
            {authError && <div style={{ color: 'var(--neon-error)', marginBottom: '1rem', fontSize: '0.9rem' }}>{authError}</div>}
            
            <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', marginBottom: '1rem' }}>
              <LogIn size={18} style={{ marginRight: '0.5rem' }}/>
              {isRegisterMode ? 'Register & Login' : 'Login'}
            </button>
            
            <div style={{ textAlign: 'center', fontSize: '0.85rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>
                {isRegisterMode ? 'Already have an account? ' : 'Need an account? '}
              </span>
              <a href="#" onClick={(e) => { e.preventDefault(); setIsRegisterMode(!isRegisterMode); setAuthError(''); }} style={{ color: 'var(--accent-primary)', textDecoration: 'none' }}>
                {isRegisterMode ? 'Sign In' : 'Register Now'}
              </a>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="loader-orb"></div>
        <h2 style={{ marginLeft: '1.5rem', fontWeight: 300, letterSpacing: '2px' }}>LOADING DATA...</h2>
      </div>
    );
  }

  return (
    <div className="app-container">
      <Sidebar 
        activePage={activePage} 
        setActivePage={setActivePage} 
        userEmail={userEmail} 
        onLogout={handleLogout} 
      />

      <main className="main-area">
        {activePage === 'overview' && (
          <Overview jobs={data.jobs} hourlyThroughput={data.hourlyThroughput} stats={data.stats} />
        )}

        {activePage === 'queues' && (
          <Queues 
            queues={data.queues} 
            projects={data.projects}
            token={token} 
            fetchData={fetchData} 
            API_BASE={API_BASE} 
          />
        )}

        {activePage === 'explorer' && (
          <JobExplorer 
            jobs={data.jobs} 
            queues={data.queues} 
            token={token} 
            fetchData={fetchData} 
            API_BASE={API_BASE} 
          />
        )}

        {activePage === 'workers' && (
          <Workers workers={data.workers} />
        )}

        {activePage === 'dlq' && (
          <DeadLetters 
            dlq={data.dlq} 
            token={token} 
            fetchData={fetchData} 
            API_BASE={API_BASE} 
          />
        )}

        {activePage === 'logs' && (
          <Executions executions={data.executions} />
        )}

        {activePage === 'projects' && (
          <Projects token={token} />
        )}
      </main>
    </div>
  );
}
