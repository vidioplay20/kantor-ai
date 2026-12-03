import React, { useEffect, useState } from 'react';
import { FolderPlus, Play, X } from 'lucide-react';

export default function ProjectTaskModal({ agents, onRefresh, onClose }) {
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');

  const [selectedProj, setSelectedProj] = useState('');
  const [selectedAgent, setSelectedAgent] = useState(agents[0]?.id || '');
  const [subfolder, setSubfolder] = useState('01_riset');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPrompt, setTaskPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await fetch('/api/projects');
    if (res.ok) {
      const json = await res.json();
      setProjects(json.projects || []);
      setTasks(json.tasks || []);
      if (!selectedProj && json.projects?.[0]) setSelectedProj(json.projects[0].id);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama: projName, deskripsi: projDesc }),
    });
    const out = await res.json();
    if (!res.ok) return setMsg(out.error);
    setProjName('');
    setProjDesc('');
    setSelectedProj(out.id);
    setMsg(`Proyek "${out.nama}" dibuat di: ${out.folderPath}`);
    await load();
  };

  const handleRunTask = async (e) => {
    e.preventDefault();
    setMsg('');
    setRunning(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: selectedAgent,
          projectId: selectedProj,
          subfolder,
          title: taskTitle,
          prompt: taskPrompt,
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        setMsg(`Gagal: ${out.error}`);
      } else {
        setMsg(`Selesai (${out.modelUsed}). Tersimpan: ${out.outputFile}`);
        setTaskTitle('');
        setTaskPrompt('');
      }
      await load();
      await onRefresh();
    } finally {
      setRunning(false);
    }
  };

  const activeProjObj = projects.find((p) => p.id === selectedProj);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ width: 680, maxWidth: '94vw', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 20px 50px rgba(0,0,0,0.25)', fontSize: 12, color: '#1e293b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
            <FolderPlus size={17} /> Proyek & Tugas Agent
          </strong>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        {msg && <div style={{ marginBottom: 10, padding: '7px 10px', borderRadius: 8, background: '#f1f5f9', border: '1px solid #cbd5e1', fontWeight: 500 }}>{msg}</div>}

        {/* Buat Proyek */}
        <form onSubmit={handleCreateProject} style={{ display: 'flex', gap: 6, marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>
          <input type="text" placeholder="Nama proyek konten..." value={projName} onChange={(e) => setProjName(e.target.value)} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
          <input type="text" placeholder="Deskripsi singkat..." value={projDesc} onChange={(e) => setProjDesc(e.target.value)} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
          <button type="submit" disabled={!projName.trim()} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
            + Buat Folder Proyek
          </button>
        </form>

        {/* Beri Tugas */}
        <form onSubmit={handleRunTask} style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 14, padding: 12, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ fontWeight: 700 }}>Jalankan Tugas Baru</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <select value={selectedProj} onChange={(e) => setSelectedProj(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
              <option value="">Pilih proyek...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
            <select value={selectedAgent} onChange={(e) => setSelectedAgent(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>{a.nama} ({a.peran})</option>
              ))}
            </select>
            <select value={subfolder} onChange={(e) => setSubfolder(e.target.value)} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
              {(activeProjObj?.subfolders || ['01_riset', '02_strategi', '03_cerita', '04_naskah', '05_suara', '06_video', '07_unggah']).map((sf) => (
                <option key={sf} value={sf}>{sf}</option>
              ))}
            </select>
          </div>
          <input type="text" placeholder="Judul tugas..." value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
          <textarea rows={3} placeholder="Instruksi / prompt tugas..." value={taskPrompt} onChange={(e) => setTaskPrompt(e.target.value)} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
          <button type="submit" disabled={running || !selectedProj || !selectedAgent || !taskPrompt.trim()} style={{ padding: '7px', borderRadius: 6, border: 'none', background: running ? '#94a3b8' : '#1d4ed8', color: '#fff', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
            <Play size={13} /> {running ? 'Agent Sedang Bekerja...' : 'Jalankan Tugas'}
          </button>
        </form>

        {/* Riwayat Tugas */}
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Riwayat Tugas ({tasks.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {tasks.map((t) => (
            <div key={t.id} style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>{t.title} — {t.agentName}</span>
                <span style={{ color: t.status === 'selesai' ? '#16a34a' : t.status === 'gagal' ? '#dc2626' : '#d97706' }}>{t.status}</span>
              </div>
              <div style={{ fontSize: 10, color: '#64748b' }}>
                Model: {t.modelUsed || '-'} · Token: {t.usage?.totalTokens ?? 'tidak tersedia'}
              </div>
              {t.outputFile && <div style={{ fontSize: 10, color: '#0f766e' }}>File: {t.outputFile}</div>}
              {t.error && <div style={{ fontSize: 10, color: '#dc2626' }}>Galat: {t.error}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
