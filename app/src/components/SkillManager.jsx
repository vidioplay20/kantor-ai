import React, { useState } from 'react';
import { BookOpen, Plus, Share2, Sparkles, Trash2, Upload } from 'lucide-react';

export default function SkillManager({ agent, onRefresh }) {
  const [nama, setNama] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [instruksi, setInstruksi] = useState('');
  const [msg, setMsg] = useState('');
  const [aiDraft, setAiDraft] = useState(null);

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg('');
    if (!/\.(txt|md)$/i.test(file.name)) {
      setMsg('Format wajib .txt atau .md');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMsg('Ukuran file melebihi batas 2 MB');
      return;
    }
    const content = await file.text();
    setNama(file.name.replace(/\.(txt|md)$/i, ''));
    setDeskripsi(`Diunggah dari ${file.name}`);
    setInstruksi(content);
  };

  const handleFormatWithAI = async () => {
    setMsg('Merapikan format dengan AI...');
    const res = await fetch('/api/skills/format-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText: instruksi || deskripsi || nama }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(`Gagal: ${out.error}`);
      return;
    }
    setAiDraft({ raw: out.formattedRaw, modelUsed: out.modelUsed });
    setMsg(`Saran format dari ${out.modelUsed}. Setujui sebelum disimpan.`);
  };

  const handleSaveSkill = async (e) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch(`/api/agents/${agent.id}/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama, deskripsi, instruksi }),
    });
    const out = await res.json();
    if (!res.ok) {
      setMsg(out.error || 'Gagal menyimpan skill');
      return;
    }
    setNama('');
    setDeskripsi('');
    setInstruksi('');
    setAiDraft(null);
    await onRefresh?.();
  };

  const skills = agent.skills || [];

  return (
    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, marginBottom: 6 }}>
        <BookOpen size={14} /> Skill: {agent.nama} ({skills.length})
      </div>
      <div style={{ fontSize: 10, color: '#64748b', marginBottom: 6 }}>
        Isi skill berupa teks instruksi murni (tidak pernah dijalankan sebagai kode).
      </div>

      {/* Upload .txt / .md */}
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, border: '1px dashed #64748b', background: '#f8fafc', cursor: 'pointer', fontSize: 11, marginBottom: 6 }}>
        <Upload size={12} /> Unggah .txt / .md (maks 2MB)
        <input type="file" accept=".txt,.md" onChange={handleUploadFile} style={{ display: 'none' }} />
      </label>

      <form onSubmit={handleSaveSkill} style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
        <input type="text" placeholder="Nama skill..." value={nama} onChange={(e) => setNama(e.target.value)} style={{ padding: '5px 7px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }} />
        <input type="text" placeholder="Deskripsi singkat..." value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} style={{ padding: '5px 7px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }} />
        <textarea rows={3} placeholder="Instruksi skill untuk agent..." value={instruksi} onChange={(e) => setInstruksi(e.target.value)} style={{ padding: '5px 7px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11, resize: 'vertical' }} />

        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" onClick={handleFormatWithAI} style={{ flex: 1, padding: '5px', borderRadius: 6, border: '1px solid #0f766e', background: '#fff', color: '#0f766e', cursor: 'pointer', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Sparkles size={12} /> Rapikan AI
          </button>
          <button type="submit" style={{ flex: 1, padding: '5px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Plus size={12} /> Simpan Skill
          </button>
        </div>
      </form>

      {aiDraft && (
        <div style={{ padding: 7, borderRadius: 6, background: '#f0fdf4', border: '1px solid #bbf7d0', marginBottom: 8, fontSize: 10 }}>
          <div style={{ fontWeight: 600 }}>Hasil Rapikan AI (setujui manual):</div>
          <pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0', maxHeight: 80, overflowY: 'auto' }}>{aiDraft.raw}</pre>
          <button
            type="button"
            onClick={() => {
              try {
                const parsed = JSON.parse(aiDraft.raw);
                if (parsed.nama) setNama(parsed.nama);
                if (parsed.deskripsi) setDeskripsi(parsed.deskripsi);
                if (parsed.instruksi) setInstruksi(parsed.instruksi);
              } catch {
                setInstruksi(aiDraft.raw);
              }
              setAiDraft(null);
            }}
            style={{ padding: '3px 8px', borderRadius: 4, border: 'none', background: '#16a34a', color: '#fff', cursor: 'pointer', fontSize: 10 }}
          >
            Terapkan ke Form
          </button>
        </div>
      )}

      {msg && <div style={{ fontSize: 10, color: '#0369a1', marginBottom: 6 }}>{msg}</div>}

      {/* Daftar Skill */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {skills.map((s) => (
          <div key={s.id} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', background: s.enabled ? '#fff' : '#f1f5f9' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600, fontSize: 11 }}>
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={async (e) => {
                    await fetch(`/api/agents/${agent.id}/skills/${s.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ enabled: e.target.checked }),
                    });
                    await onRefresh?.();
                  }}
                />
                {s.nama}
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                {agent.timId && (
                  <button
                    title="Bagikan ke tim"
                    onClick={async () => {
                      const r = await fetch(`/api/agents/${agent.id}/skills/${s.id}/share-team`, { method: 'POST' });
                      const out = await r.json();
                      setMsg(r.ok ? `Dibagikan ke ${out.sharedTo} anggota tim.` : out.error);
                      await onRefresh?.();
                    }}
                    style={{ border: 'none', background: 'none', color: '#0284c7', cursor: 'pointer' }}
                  >
                    <Share2 size={12} />
                  </button>
                )}
                <button
                  title="Hapus skill"
                  onClick={async () => {
                    await fetch(`/api/agents/${agent.id}/skills/${s.id}`, { method: 'DELETE' });
                    await onRefresh?.();
                  }}
                  style={{ border: 'none', background: 'none', color: '#ef4444', cursor: 'pointer' }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
            {s.deskripsi && <div style={{ fontSize: 10, color: '#64748b' }}>{s.deskripsi}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
