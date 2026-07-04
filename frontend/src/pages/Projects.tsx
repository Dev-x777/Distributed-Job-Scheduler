import React, { useState, useEffect } from 'react';
import type { Organization, Project } from '../types';

interface ProjectsProps {
  token: string | null;
}

export function Projects({ token }: ProjectsProps) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Forms
  const [newOrgName, setNewOrgName] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState('');

  const fetchData = async () => {
    if (!token) return;
    try {
      const [orgsRes, projRes] = await Promise.all([
        fetch('http://localhost:3000/api/projects/organizations', {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch('http://localhost:3000/api/projects', {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      if (!orgsRes.ok || !projRes.ok) throw new Error('Failed to fetch data');

      const orgsData = await orgsRes.json();
      const projData = await projRes.json();

      setOrganizations(orgsData);
      setProjects(projData);
      
      if (orgsData.length > 0 && !selectedOrgId) {
        setSelectedOrgId(orgsData[0].id);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim() || !token) return;
    
    try {
      const res = await fetch('http://localhost:3000/api/projects/organizations', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newOrgName })
      });
      if (res.ok) {
        setNewOrgName('');
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateProj = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim() || !selectedOrgId || !token) return;

    try {
      const res = await fetch('http://localhost:3000/api/projects', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newProjName, organizationId: selectedOrgId })
      });
      if (res.ok) {
        setNewProjName('');
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) return <div className="loading-state">Loading Projects...</div>;
  if (error) return <div className="error-state">Error: {error}</div>;

  return (
    <>
      <div className="section-header">
        <h1 className="text-3xl font-bold tracking-tight">Organizations & Projects</h1>
        <p className="text-muted-foreground mt-2">Manage your organizations and their corresponding projects.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: '2rem', marginTop: '2rem' }}>
        
        {/* Organizations Section */}
        <div className="data-panel" style={{ padding: '2rem' }}>
          <h2 className="panel-title" style={{ marginBottom: '1.5rem', fontSize: '1.25rem' }}>Organizations</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map(org => (
                <tr key={org.id}>
                  <td className="code-font text-xs" style={{ color: 'var(--accent)' }}>{org.id.slice(0, 8)}</td>
                  <td className="font-medium">{org.name}</td>
                  <td className="text-muted-foreground">{new Date(org.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
              {organizations.length === 0 && (
                <tr><td colSpan={3} className="text-center text-muted-foreground">No organizations found</td></tr>
              )}
            </tbody>
          </table>

          <form onSubmit={handleCreateOrg} style={{ marginTop: '2rem', display: 'flex', gap: '1rem' }}>
            <input 
              type="text" 
              className="form-input" 
              style={{ flex: 1 }} 
              placeholder="New Organization Name" 
              value={newOrgName}
              onChange={e => setNewOrgName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">Create Org</button>
          </form>
        </div>

        {/* Projects Section */}
        <div className="data-panel" style={{ padding: '2rem' }}>
          <h2 className="panel-title" style={{ marginBottom: '1.5rem', fontSize: '1.25rem' }}>Projects</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Organization ID</th>
                <th>Queues</th>
              </tr>
            </thead>
            <tbody>
              {projects.map(proj => (
                <tr key={proj.id}>
                  <td className="font-medium">{proj.name}</td>
                  <td className="code-font text-xs">{proj.organizationId.slice(0, 8)}</td>
                  <td>
                    <span className="badge badge-success">{proj._count?.queues || 0}</span>
                  </td>
                </tr>
              ))}
              {projects.length === 0 && (
                <tr><td colSpan={3} className="text-center text-muted-foreground">No projects found</td></tr>
              )}
            </tbody>
          </table>

          <form onSubmit={handleCreateProj} style={{ marginTop: '2rem', display: 'flex', gap: '1rem' }}>
            <select 
              className="form-input" 
              value={selectedOrgId} 
              onChange={e => setSelectedOrgId(e.target.value)}
              style={{ flex: 1 }}
            >
              {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
            </select>
            <input 
              type="text" 
              className="form-input" 
              style={{ flex: 1.5 }} 
              placeholder="New Project Name" 
              value={newProjName}
              onChange={e => setNewProjName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">Create Project</button>
          </form>
        </div>

      </div>
    </>
  );
}
