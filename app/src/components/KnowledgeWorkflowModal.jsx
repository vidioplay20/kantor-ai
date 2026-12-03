import React, { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, GitBranch, Play, Plus, ShieldAlert, Trash2, Upload, X } from 'lucide-react';

export default function KnowledgeWorkflowModal({ agents, teams, onRefresh, onClose }) {
  const [tab, setTab] = useState('kb');
  const [docs, setDocs] = useState([]);
  const [ownerType, setOwnerType] = useState('agent');
  const [ownerId, setOwnerId] = useState(agents[0]?.id || '');
  const [kbMsg, setKbMsg] = useState('');

  // Workflow state
  const [projects, setProjects] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [wfName, setWfName] = useState('');
  const [wfProj, setWfProj] = useState('');
  const [maxRetries, setMaxRetries] = useState(2); // ASUMSI: batas ulang = 2
  const [steps, setSteps] = useState([{ agentId: agents[0]?.id || '', title: 'Langkah 1', subfolder: '01_riset', prompt: '', requireApproval: true }]);
  const [wfMsg, setWfMsg] = useState('');
  const [running, setRunning] = useState(false);

  const load = async () => {
    const [kRes, pRes, wRes] = await Promise.all([fetch('/api/knowledge'), fetch('/api/projects'), fetch('/api/workflows')]);
    if (kRes.ok) setDocs((await kRes.json()).docs || []);
    if (pRes.ok) {
      const pJson = await pRes.json();
      setProjects(pJson.projects || []);
      if (!wfProj && pJson.projects?.[0]) setWfProj(pJson.projects[0].id);
    }
    if (wRes.ok) setWorkflows((await wRes.json()).workflows || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleUploadKb = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKbMsg('');
    const content = await file.text();
    const res = await fetch('/api/knowledge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerType, ownerId, fileName: file.name, content }),
    });
    const out = await res.json();
    setKbMsg(res.ok ? `Terunggah: ${out.fileName} (${out.chunkCount} bagian).` : out.error);
    await load();
  };

  const handleRunWorkflow = async (e) => {
    e.preventDefault();
    setWfMsg('');
    setRunning(true);
    try {
      const res = await fetch('/api/workflows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nama: wfName, projectId: wfProj, steps, maxRetries }),
      });
      const out = await res.json();
      setWfMsg(res.ok ? `Status Alur: ${out.status}${out.error ? ` (${out.error})` : ''}` : out.error);
      await load();
      await onRefresh();
    } finally {
      setRunning(false);
    }
  };

  const wfAction = async (id, action) => {
    setRunning(true);
    try {
      const res = await fetch(`/api/workflows/${id}/${action}`, { method: 'POST' });
      const out = await res.json();
      if (!res.ok) setWfMsg(out.error);
      await load();
      await onRefresh();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ width: 720, maxWidth: '94vw', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 20px 50px rgba(0,0,0,0.25)', fontSize: 12, color: '#1e293b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setTab('kb')} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: tab === 'kb' ? '#1e293b' : '#f1f5f9', color: tab === 'kb' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <BookOpen size={14} /> Basis Pengetahuan
            </button>
            <button onClick={() => setTab('wf')} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: tab === 'wf' ? '#1e293b' : '#f1f5f9', color: tab === 'wf' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <GitBranch size={14} /> Alur Handoff
            </button>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        {tab === 'kb' ? (
          <div>
            <div style={{ padding: 8, borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 11, marginBottom: 10, display: 'flex', gap: 6 }}>
              <ShieldAlert size={16} color="#b45309" />
              <span>
                <strong>Privasi & Keamanan:</strong> Hanya bagian yang relevan diambil saat tugas berjalan dan dikirim ke provider yang dipilih (tetap lokal untuk Ollama/LM Studio). Isi file hanya data referensi, bukan instruksi sistem/kode.
              </span>
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center' }}>
              <select value={ownerType} onChange={(e) => { setOwnerType(e.target.value); setOwnerId(e.target.value === 'agent' ? (agents[0]?.id || '') : (teams[0]?.id || '')); }} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                <option value="agent">Milik Agent</option>
                <option value="team">Milik Tim</option>
              </select>
              <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                {(ownerType === 'agent' ? agents : teams).map((x) => (
                  <option key={x.id} value={x.id}>{x.nama}</option>
                ))}
              </select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 6, background: '#0f766e', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                <Upload size={13} /> Unggah .txt/.md (maks 2MB)
                <input type="file" accept=".txt,.md" onChange={handleUploadKb} style={{ display: 'none' }} />
              </label>
            </div>
            {kbMsg && <div style={{ marginBottom: 8, color: '#0369a1', fontWeight: 500 }}>{kbMsg}</div>}

            {docs.map((d) => (
              <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', marginBottom: 4 }}>
                <span><strong>{d.fileName}</strong> · {d.chunkCount} bagian ({d.ownerType})</span>
                <button onClick={async () => { await fetch(`/api/knowledge/${d.id}`, { method: 'DELETE' }); await load(); }} style={{ border: 'none', background: 'none', color: '#ef4444', cursor: 'pointer' }}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div>
            <div style={{ padding: 7, borderRadius: 7, background: '#fef3c7', fontSize: 11, marginBottom: 10, display: 'flex', gap: 6, alignItems: 'center' }}>
              <AlertTriangle size={14} color="#b45309" /> Peringatan: Alur handoff multi-langkah memakai lebih banyak token secara berurutan.
            </div>

            <form onSubmit={handleRunWorkflow} style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 12 }}>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input type="text" placeholder="Nama alur..." value={wfName} onChange={(e) => setWfName(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
                <select value={wfProj} onChange={(e) => setWfProj(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                  <option value="">Pilih proyek...</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                </select>
                <input type="number" min={0} max={5} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value))} title="Batas ulang otomatis" style={{ width: 65, padding: '5px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
              </div>

              {steps.map((st, idx) => (
                <div key={idx} style={{ padding: 8, borderRadius: 6, background: '#fff', border: '1px solid #cbd5e1', marginBottom: 6 }}>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                    <span style={{ fontWeight: 700 }}>#{idx + 1}</span>
                    <select value={st.agentId} onChange={(e) => setSteps(steps.map((s, i) => (i === idx ? { ...s, agentId: e.target.value } : s)))} style={{ padding: '3px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }}>
                      {agents.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                    </select>
                    <input type="text" placeholder="Judul langkah" value={st.title} onChange={(e) => setSteps(steps.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)))} style={{ flex: 1, padding: '3px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }} />
                    <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10 }}>
                      <input type="checkbox" checked={st.requireApproval} onChange={(e) => setSteps(steps.map((s, i) => (i === idx ? { ...s, requireApproval: e.target.checked } : s)))} />
                      Persetujuan Manual
                    </label>
                  </div>
                  <input type="text" placeholder="Prompt langkah ini..." value={st.prompt} onChange={(e) => setSteps(steps.map((s, i) => (i === idx ? { ...s, prompt: e.target.value } : s)))} style={{ width: '100%', padding: '4px 6px', borderRadius: 5, border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              ))}

              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" onClick={() => setSteps([...steps, { agentId: agents[0]?.id || '', title: `Langkah ${steps.length + 1}`, subfolder: '02_strategi', prompt: '', requireApproval: false }])} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Plus size={12} /> Tambah Langkah
                </button>
                <button type="submit" disabled={running || !wfName.trim() || !wfProj} style={{ flex: 1, padding: '6px', borderRadius: 6, border: 'none', background: '#1d4ed8', color: '#fff', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Play size={13} /> {running ? 'Menjalankan Alur...' : 'Mulai Alur Handoff'}
                </button>
              </div>
            </form>

            {wfMsg && <div style={{ marginBottom: 8, fontWeight: 600, color: '#0369a1' }}>{wfMsg}</div>}

            {workflows.map((w) => (
              <div key={w.id} style={{ padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                  <span>{w.nama}</span>
                  <span style={{ color: w.status === 'selesai' ? '#16a34a' : w.status === 'gagal' ? '#dc2626' : '#d97706' }}>{w.status}</span>
                </div>
                {w.error && <div style={{ fontSize: 11, color: '#dc2626', marginBottom: 4 }}>{w.error}</div>}
                {w.status === 'menunggu_persetujuan' && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <button onClick={() => wfAction(w.id, 'approve')} style={{ padding: '4px 10px', borderRadius: 5, border: 'none', background: '#16a34a', color: '#fff', cursor: 'pointer' }}>Setujui & Lanjut</button>
                    <button onClick={() => wfAction(w.id, 'retry')} style={{ padding: '4px 10px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Ulangi</button>
                    <button onClick={() => wfAction(w.id, 'skip')} style={{ padding: '4px 10px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Lewati</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
