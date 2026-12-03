import React, { useState } from 'react';
import { Download, Layers, Plus, Trash2, Upload, X } from 'lucide-react';

export default function TeamManagerModal({
  teams,
  templates,
  agents,
  maxAgents,
  onRefresh,
  onClose,
}) {
  const [nama, setNama] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [color, setColor] = useState('#3b82f6');
  const [leaderId, setLeaderId] = useState('');
  const [memberIds, setMemberIds] = useState([]);
  const [msg, setMsg] = useState('');

  // State terapkan templat dengan pilihan peran jika mendekati batas 12
  const [applyingTpl, setApplyingTpl] = useState(null);
  const [selectedRoles, setSelectedRoles] = useState([]);

  const remaining = maxAgents - agents.length;

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama, deskripsi, color, leaderId: leaderId || null, memberIds }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error);
      return;
    }
    setNama('');
    setDeskripsi('');
    setMemberIds([]);
    setLeaderId('');
    await onRefresh();
  };

  const handleApplyTemplate = async () => {
    if (!applyingTpl) return;
    setMsg('');
    const res = await fetch(`/api/templates/${applyingTpl.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedRoles }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || 'Gagal menerapkan templat');
      return;
    }
    setApplyingTpl(null);
    setMsg(`Tim "${out.team.nama}" dibuat (${out.createdAgents.length} agent).`);
    await onRefresh();
  };

  const handleSaveTeamAsTemplate = async (team) => {
    const members = agents.filter((a) => a.timId === team.id);
    const res = await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama: `Templat ${team.nama}`,
        deskripsi: team.deskripsi,
        color: team.color,
        roles: members.map((m) => m.peran),
        subfolders: team.subfolders || [],
      }),
    });
    if (res.ok) {
      setMsg(`Tim "${team.nama}" disimpan sebagai templat.`);
      await onRefresh();
    }
  };

  const handleExportTemplate = (tpl) => {
    const clean = { nama: tpl.nama, deskripsi: tpl.deskripsi, color: tpl.color, roles: tpl.roles, subfolders: tpl.subfolders };
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.nama.toLowerCase().replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTemplate = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = await fetch('/api/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      if (res.ok) {
        setMsg(`Templat "${parsed.nama}" berhasil diimpor.`);
        await onRefresh();
      }
    } catch {
      setMsg('File JSON templat tidak valid.');
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ width: 680, maxWidth: '94vw', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 20px 50px rgba(0,0,0,0.25)', fontSize: 12, color: '#1e293b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Layers size={17} /> Kelola Tim & Templat Tim (Sisa kapasitas agent: {remaining}/{maxAgents})
          </strong>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        {msg && <div style={{ marginBottom: 10, padding: '7px 10px', borderRadius: 8, background: '#f1f5f9', border: '1px solid #cbd5e1', fontWeight: 500 }}>{msg}</div>}

        {/* Buat Tim Manual */}
        <form onSubmit={handleCreateTeam} style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Buat Tim Baru</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <input type="text" placeholder="Nama tim..." value={nama} onChange={(e) => setNama(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} title="Warna penanda tim" style={{ width: 34, height: 28, border: 'none', background: 'none', cursor: 'pointer' }} />
          </div>
          <input type="text" placeholder="Deskripsi..." value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} style={{ width: '100%', padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginBottom: 6, boxSizing: 'border-box' }} />
          <div style={{ fontSize: 11, color: '#475569', marginBottom: 4 }}>Pilih anggota (1 agent maks 1 tim):</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {agents.map((a) => (
              <label key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, background: '#fff', padding: '2px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }}>
                <input
                  type="checkbox"
                  checked={memberIds.includes(a.id)}
                  onChange={(e) => setMemberIds((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)))}
                />
                {a.nama}
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <select value={leaderId} onChange={(e) => setLeaderId(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}>
              <option value="">Pemimpin tim (opsional)</option>
              {agents.filter((a) => memberIds.includes(a.id)).map((a) => (
                <option key={a.id} value={a.id}>{a.nama}</option>
              ))}
            </select>
            <button type="submit" style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
              <Plus size={13} /> Buat Tim
            </button>
          </div>
        </form>

        {/* Daftar Tim */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Daftar Tim ({teams.length})</div>
          {teams.map((t) => {
            const members = agents.filter((a) => a.timId === t.id);
            return (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 99, background: t.color }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>{t.nama} ({members.length} anggota)</div>
                    <div style={{ fontSize: 10, color: '#64748b' }}>{members.map((m) => m.nama).join(', ') || 'Belum ada anggota'}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button onClick={() => handleSaveTeamAsTemplate(t)} style={{ padding: '3px 8px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: 10 }}>
                    Simpan Templat
                  </button>
                  <button
                    onClick={async () => {
                      await fetch(`/api/teams/${t.id}`, { method: 'DELETE' });
                      await onRefresh();
                    }}
                    style={{ border: 'none', background: '#fee2e2', color: '#dc2626', borderRadius: 5, padding: '3px 6px', cursor: 'pointer' }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Templat Tim */}
        <div style={{ paddingTop: 10, borderTop: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong>Templat Tim Siap Pakai</strong>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, border: '1px dashed #64748b', background: '#f8fafc', cursor: 'pointer', fontSize: 11 }}>
              <Upload size={12} /> Impor Templat JSON
              <input type="file" accept=".json" onChange={handleImportTemplate} style={{ display: 'none' }} />
            </label>
          </div>
          {templates.map((tpl) => (
            <div key={tpl.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 5 }}>
              <div>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 99, background: tpl.color }} /> {tpl.nama}
                </div>
                <div style={{ fontSize: 10, color: '#64748b' }}>Peran: {(tpl.roles || []).join(' → ')}</div>
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <button onClick={() => handleExportTemplate(tpl)} title="Ekspor JSON" style={{ padding: '4px 7px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                  <Download size={12} />
                </button>
                <button
                  onClick={() => {
                    setApplyingTpl(tpl);
                    setSelectedRoles(tpl.roles || []);
                  }}
                  style={{ padding: '4px 9px', borderRadius: 5, border: 'none', background: '#1d4ed8', color: '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
                >
                  Terapkan
                </button>
              </div>
            </div>
          ))}

          {applyingTpl && (
            <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: '#eff6ff', border: '1px solid #bfdbfe' }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                Terapkan "{applyingTpl.nama}" (Pilih peran — sisa kapasitas: {remaining})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {(applyingTpl.roles || []).map((r) => (
                  <label key={r} style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#fff', padding: '3px 7px', borderRadius: 5, border: '1px solid #cbd5e1', fontSize: 11 }}>
                    <input
                      type="checkbox"
                      checked={selectedRoles.includes(r)}
                      onChange={(e) => setSelectedRoles((prev) => (e.target.checked ? [...prev, r] : prev.filter((x) => x !== r)))}
                    />
                    {r}
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={handleApplyTemplate} style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: '#1d4ed8', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                  Buat {selectedRoles.length} Agent
                </button>
                <button onClick={() => setApplyingTpl(null)} style={{ padding: '5px 12px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
