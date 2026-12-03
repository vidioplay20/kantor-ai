import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, KeyRound, Plus, Plug, Trash2, X, Zap } from 'lucide-react';

export default function ProviderSettingsModal({ onClose }) {
  const [data, setData] = useState({ popular: [], connected: {}, combo: [], siwc: { clientId: '' } });
  const [editing, setEditing] = useState(null); // { id, name, kind, baseUrl, apiKey, defaultModel }
  const [testMsg, setTestMsg] = useState('');
  const [siwcClientId, setSiwcClientId] = useState('');
  const [newComboProvider, setNewComboProvider] = useState('');
  const [newComboModel, setNewComboModel] = useState('');

  const load = async () => {
    const res = await fetch('/api/providers');
    if (res.ok) {
      const json = await res.json();
      setData(json);
      setSiwcClientId(json.siwc?.clientId || '');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveProviderForm = async (e) => {
    e.preventDefault();
    setTestMsg('');
    const res = await fetch('/api/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    });
    if (res.ok) {
      setData(await res.json());
      setEditing(null);
    }
  };

  const testProvider = async (providerId, model) => {
    setTestMsg(`Menguji ${providerId}...`);
    const res = await fetch('/api/providers/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerId, model }),
    });
    const out = await res.json();
    if (out.ok) {
      setTestMsg(`Berhasil: ${out.providerName} (${out.model}) menjawab: "${out.reply}"`);
    } else {
      setTestMsg(`Gagal (${providerId}): ${out.error}`);
    }
  };

  const updateCombo = async (nextCombo) => {
    const res = await fetch('/api/combo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ combo: nextCombo }),
    });
    if (res.ok) setData(await res.json());
  };

  const testCombo = async () => {
    setTestMsg('Menguji Combo Fallback Router...');
    const res = await fetch('/api/combo/test', { method: 'POST' });
    const out = await res.json();
    if (out.ok) {
      setTestMsg(
        `Combo menjawab dari ${out.providerName} (${out.model})${out.fallbackUsed ? ' [FALLBACK AKTIF]' : ''}`
      );
    } else {
      setTestMsg(`Combo gagal: ${out.error}`);
    }
  };

  const connectedList = Object.values(data.connected || {});

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
      }}
    >
      <div
        style={{
          width: 720,
          maxWidth: '94vw',
          maxHeight: '88vh',
          overflowY: 'auto',
          background: '#fff',
          borderRadius: 14,
          padding: 20,
          boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
          fontSize: 12,
          color: '#1e293b',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
            <KeyRound size={17} /> Pengaturan Provider AI & Combo Fallback
          </strong>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        {testMsg && (
          <div style={{ marginBottom: 12, padding: '8px 10px', borderRadius: 8, background: '#f1f5f9', border: '1px solid #cbd5e1', fontWeight: 500 }}>
            {testMsg}
          </div>
        )}

        {/* 1. Connected Providers */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, marginBottom: 6, color: '#334155' }}>Connected providers ({connectedList.length})</div>
          {connectedList.length === 0 ? (
            <div style={{ color: '#64748b', fontStyle: 'italic' }}>Belum ada provider terhubung. Pilih dari daftar di bawah.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {connectedList.map((p) => (
                <div
                  key={p.id}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc' }}
                >
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <CheckCircle2 size={13} color="#16a34a" /> {p.name}
                      <span style={{ fontSize: 10, color: '#64748b', fontWeight: 400 }}>({p.baseUrl})</span>
                    </div>
                    <div style={{ fontSize: 11, color: '#475569' }}>
                      Model: <strong>{p.defaultModel || '-'}</strong> · Kunci: {p.hasKey ? p.maskedKey : 'Tidak diperlukan'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={() => testProvider(p.id, p.defaultModel)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                      Uji Koneksi
                    </button>
                    <button onClick={() => setEditing({ ...p, apiKey: '' })} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                      Ubah
                    </button>
                    <button
                      onClick={async () => {
                        const r = await fetch(`/api/providers/${p.id}`, { method: 'DELETE' });
                        if (r.ok) setData(await r.json());
                      }}
                      style={{ padding: '4px 6px', borderRadius: 6, border: 'none', background: '#fee2e2', color: '#dc2626', cursor: 'pointer' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Popular Providers + Custom + Sign in with ChatGPT DevKit */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, marginBottom: 6, color: '#334155' }}>Popular providers & Custom</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {data.popular.map((p) => (
              <div key={p.id} style={{ padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{p.name}</div>
                  <div style={{ fontSize: 10, color: '#64748b' }}>{p.needsKey ? 'API Key' : 'Lokal tanpa key'}</div>
                </div>
                <button
                  onClick={() =>
                    setEditing({
                      id: p.id,
                      name: p.name,
                      kind: p.kind,
                      baseUrl: data.connected[p.id]?.baseUrl || p.defaultBaseUrl,
                      defaultModel: data.connected[p.id]?.defaultModel || '',
                      apiKey: '',
                    })
                  }
                  style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #0f766e', background: '#fff', color: '#0f766e', cursor: 'pointer', fontWeight: 600 }}
                >
                  {data.connected[p.id] ? 'Configure' : 'Connect'}
                </button>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => setEditing({ id: `custom_${Date.now()}`, name: 'Custom OpenAI Server', kind: 'openai', baseUrl: 'http://localhost:8000/v1', defaultModel: '', apiKey: '' })}
              style={{ padding: '6px 10px', borderRadius: 7, border: '1px dashed #64748b', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
            >
              <Plug size={13} /> + Custom Provider (OpenAI-Compatible)
            </button>

            {/* Sign in with ChatGPT DevKit */}
            <div style={{ flex: 1, minWidth: 260, padding: '6px 10px', borderRadius: 7, border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 600 }}>Sign in with ChatGPT (DevKit):</span>
              <input
                type="text"
                placeholder="OpenAI OAuth Client ID..."
                value={siwcClientId}
                onChange={(e) => setSiwcClientId(e.target.value)}
                style={{ flex: 1, padding: '3px 6px', borderRadius: 5, border: '1px solid #cbd5e1', fontSize: 11 }}
              />
              <button
                onClick={async () => {
                  const r = await fetch('/api/siwc/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ clientId: siwcClientId }),
                  });
                  if (r.ok) {
                    setData(await r.json());
                    setTestMsg(siwcClientId ? 'Client ID Sign in with ChatGPT tersimpan (butuh pendaftaran app di developers.openai.com/siwc).' : 'Client ID kosong.');
                  }
                }}
                style={{ padding: '4px 8px', borderRadius: 5, border: 'none', background: '#111827', color: '#fff', cursor: 'pointer', fontSize: 11 }}
              >
                Simpan ID
              </button>
            </div>
          </div>
        </div>

        {/* Form Edit / Connect Provider */}
        {editing && (
          <form onSubmit={saveProviderForm} style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: '#f0fdf4', border: '1px solid #bbf7d0', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 700 }}>Konfigurasi {editing.name}</div>
            <input type="text" placeholder="Nama tampilan" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
            <input type="text" placeholder="Base URL" value={editing.baseUrl} onChange={(e) => setEditing({ ...editing, baseUrl: e.target.value })} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
            <input type="text" placeholder="Nama model (isi sendiri, mis. gemini-2.5-flash / llama3)" value={editing.defaultModel} onChange={(e) => setEditing({ ...editing, defaultModel: e.target.value })} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
            <input type="password" placeholder="API Key (kosongkan jika tidak mengubah / lokal)" value={editing.apiKey} onChange={(e) => setEditing({ ...editing, apiKey: e.target.value })} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="submit" style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>Simpan Terenkripsi</button>
              <button type="button" onClick={() => setEditing(null)} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Batal</button>
            </div>
          </form>
        )}

        {/* 3. Combo Fallback Router */}
        <div style={{ paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#334155' }}>
              <Zap size={14} color="#d97706" /> Combo Fallback Router (Urutan Prioritas)
            </strong>
            <button onClick={testCombo} style={{ padding: '4px 10px', borderRadius: 6, border: 'none', background: '#d97706', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
              Uji Combo
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <select value={newComboProvider} onChange={(e) => setNewComboProvider(e.target.value)} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
              <option value="">Pilih provider terhubung...</option>
              {connectedList.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Nama model untuk combo ini..."
              value={newComboModel}
              onChange={(e) => setNewComboModel(e.target.value)}
              style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
            />
            <button
              onClick={() => {
                if (!newComboProvider || !newComboModel.trim()) return;
                updateCombo([...data.combo, { id: `c_${Date.now()}`, providerId: newComboProvider, model: newComboModel.trim(), enabled: true }]);
                setNewComboModel('');
              }}
              style={{ padding: '5px 10px', borderRadius: 6, border: 'none', background: '#1e293b', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <Plus size={13} /> Tambah
            </button>
          </div>

          {data.combo.map((row, idx) => (
            <div key={row.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', marginBottom: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={row.enabled !== false}
                  onChange={(e) => {
                    const next = [...data.combo];
                    next[idx] = { ...row, enabled: e.target.checked };
                    updateCombo(next);
                  }}
                />
                <span style={{ fontWeight: 600 }}>#{idx + 1}</span>
                <span>{data.connected[row.providerId]?.name || row.providerId}</span>
                <code style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: 4 }}>{row.model}</code>
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => testProvider(row.providerId, row.model)} style={{ padding: '2px 6px', borderRadius: 4, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontSize: 10 }}>Uji</button>
                <button
                  disabled={idx === 0}
                  onClick={() => {
                    const next = [...data.combo];
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    updateCombo(next);
                  }}
                  style={{ border: '1px solid #cbd5e1', background: '#fff', borderRadius: 4, cursor: 'pointer' }}
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  disabled={idx === data.combo.length - 1}
                  onClick={() => {
                    const next = [...data.combo];
                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                    updateCombo(next);
                  }}
                  style={{ border: '1px solid #cbd5e1', background: '#fff', borderRadius: 4, cursor: 'pointer' }}
                >
                  <ArrowDown size={12} />
                </button>
                <button onClick={() => updateCombo(data.combo.filter((_, i) => i !== idx))} style={{ border: 'none', background: '#fee2e2', color: '#dc2626', borderRadius: 4, cursor: 'pointer' }}>
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
