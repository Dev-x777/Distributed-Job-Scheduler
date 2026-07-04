import React from 'react';
import { LogIn } from 'lucide-react';

interface SidebarProps {
  activePage: string;
  setActivePage: (page: string) => void;
  userEmail: string | null;
  onLogout: () => void;
}

export function Sidebar({ activePage, setActivePage, userEmail, onLogout }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand-header">
        <div className="brand-orb"></div>
        <div className="brand-title">Scheduler</div>
      </div>
      
      <nav className="nav-menu">
        <a href="#" className={`nav-item ${activePage === 'overview' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('overview'); }}>
          <span>Overview</span>
        </a>
        <a href="#" className={`nav-item ${activePage === 'projects' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('projects'); }}>
          <span>Projects</span>
        </a>
        <a href="#" className={`nav-item ${activePage === 'queues' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('queues'); }}>
          <span>Queues</span>
        </a>
        <a href="#" className={`nav-item ${activePage === 'explorer' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('explorer'); }}>
          <span>Job Explorer</span>
        </a>
        <a href="#" className={`nav-item ${activePage === 'workers' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('workers'); }}>
          <span>Workers</span>
        </a>
        <a href="#" className={`nav-item ${activePage === 'dlq' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('dlq'); }}>
          <span>Dead Letters</span>
        </a>
        <a href="#" className={`nav-item ${activePage === 'logs' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); setActivePage('logs'); }}>
          <span>Executions</span>
        </a>
      </nav>

      <div className="user-footer">
        <div className="avatar">{userEmail ? userEmail.charAt(0).toUpperCase() : 'A'}</div>
        <div style={{ overflow: 'hidden' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, textOverflow: 'ellipsis', whiteSpace: 'nowrap', overflow: 'hidden' }}>{userEmail}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Admin</div>
        </div>
        <button 
          onClick={onLogout} 
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', marginLeft: 'auto' }}
          title="Logout"
        >
          <LogIn size={16} style={{ transform: 'rotate(180deg)' }} />
        </button>
      </div>
    </aside>
  );
}
