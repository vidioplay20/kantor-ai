import React, { useEffect, useState } from 'react';
import { Activity, Download, Gauge, X } from 'lucide-react';

export default function ActivityAndTokenModal({ onClose }) {
  const [tab, setTab] = useState('logs');
  const [logs, setLogs] = useState([]);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [tokenData, setTokenData] = useState({ records: [], tokenConfig: { limits: {}, pricesPer1k: {} } });
  const [limits, setLimits] = useState({ perAgent: 0, perProject: 0, global: 0, action: 'stop' });
  const [priceInput, setPriceInput] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const load = async () => {
    const [lRes, tRes] = await Promise.all([
      fetch(`/api/logs?q=${encodeURIComponent(query)}&type=${encodeURIComponent(typeFilter)}`),
      fetch('/api/token-usage'),
    ]);
    if (lRes.ok) setLogs((await lRes.json()).logs || []);
    if (tRes.ok) {
      const td = await tRes.json();
      setTokenData(td);
      setLimits(td.tokenConfig?.limits || { perAgent: 0, perProject: 0, global: 0, action: 'stop' });
      setPriceInput(td.tokenConfig?.pricesPer1k?.default ?? '');
    }
  };

  useEffect(() => {
    load();
  }, [query, typeFilter]);

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `log_kantor_ai_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const records = tokenData.records || [];
  const hasAnyTokenData = records.some((r) => typeof r.totalTokens === 'number');
  const totalTokens = records.reduce((s, r) => s + (typeof r.totalTokens === 'number' ? r.totalTokens : 0), 0);
  const priceNum = parseFloat(priceInput);
  const estimatedCost = !isNaN(priceNum) && priceNum > 0 && hasAnyTokenData ? ((totalTokens / 1000) * priceNum).toFixed(4) : null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ width: 700, maxWidth: '94vw', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 20px 50px rgba(0,0,0,0.25)', fontSize: 12, color: '#1e293b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setTab('logs')} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: tab === 'logs' ? '#1e293b' : '#f1f5f9', color: tab === 'logs' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Activity size={14} /> Log Aktivitas
            </button>
            <button onClick={() => setTab('tokens')} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: tab === 'tokens' ? '#1e293b' : '#f1f5f9', color: tab === 'tokens' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Gauge size={14} /> Meter Token & Batas
            </button>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        {tab === 'logs' ? (
          <div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <input type="text" placeholder="Cari log / agent..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                <option value="">Semua jenis</option>
                <option value="tugas_mulai">tugas_mulai</option>
                <option value="tugas_selesai">tugas_selesai</option>
                <option value="tugas_gagal">tugas_gagal</option>
                <option value="combo_fallback">combo_fallback</option>
                <option value="batas_token">batas_token</option>
              </select>
              <button onClick={exportLogs} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Download size={13} /> Ekspor
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {logs.length === 0 && <div style={{ color: '#64748b', fontStyle: 'italic' }}>Belum ada entri log.</div>}
              {logs.map((l) => (
                <div key={l.id} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11 }}>
                  <span style={{ color: '#64748b' }}>{l.timestamp.slice(11, 19)}</span> ·{' '}
                  <strong>[{l.type}]</strong> {l.agentName ? `(${l.agentName}) ` : ''}{l.message}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Ringkasan Pemakaian Nyata (Data Provider)</div>
              <div>Total Token: <strong>{hasAnyTokenData ? totalTokens : 'tidak tersedia'}</strong></div>
              <div>Total Permintaan Tercatat: <strong>{records.length}</strong></div>
              <div>Biaya (hanya jika harga diisi pengguna): <strong>{estimatedCost !== null ? `${estimatedCost} (sesuai mata uang harga Anda)` : 'Belum diisi'}</strong></div>
            </div>

            <div style={{ padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Atur Batas Token & Harga Sendiri</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 8 }}>
                <label style={{ fontSize: 11 }}>
                  Batas per Agent (0=bebas)
                  <input type="number" value={limits.perAgent || 0} onChange={(e) => setLimits({ ...limits, perAgent: Number(e.target.value) })} style={{ width: '100%', padding: '4px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }} />
                </label>
                <label style={{ fontSize: 11 }}>
                  Batas per Proyek
                  <input type="number" value={limits.perProject || 0} onChange={(e) => setLimits({ ...limits, perProject: Number(e.target.value) })} style={{ width: '100%', padding: '4px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }} />
                </label>
                <label style={{ fontSize: 11 }}>
                  Batas Total
                  <input type="number" value={limits.global || 0} onChange={(e) => setLimits({ ...limits, global: Number(e.target.value) })} style={{ width: '100%', padding: '4px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }} />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select value={limits.action || 'stop'} onChange={(e) => setLimits({ ...limits, action: e.target.value })} style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                  <option value="stop">Saat tercapai: Berhenti & minta konfirmasi</option>
                  <option value="fallback">Saat tercapai: Pindah combo berikutnya</option>
                </select>
                <input type="number" step="0.0001" placeholder="Harga / 1K token (opsional)" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
                <button
                  onClick={async () => {
                    await fetch('/api/token-config', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ limits, pricesPer1k: { default: priceInput } }),
                    });
                    setSavedMsg('Pengaturan token tersimpan.');
                    await load();
                  }}
                  style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', fontWeight: 600 }}
                >
                  Simpan
                </button>
              </div>
              {savedMsg && <div style={{ color: '#16a34a', fontSize: 11, marginTop: 4 }}>{savedMsg}</div>}
            </div>

            <div style={{ fontWeight: 700, marginBottom: 6 }}>Rincian per Permintaan</div>
            {records.map((r) => (
              <div key={r.id} style={{ padding: '5px 8px', borderBottom: '1px solid #e2e8f0', fontSize: 11, display: 'flex', justifyContent: 'space-between' }}>
                <span>{r.agentName} · {r.providerName}/{r.model}</span>
                <span>{typeof r.totalTokens === 'number' ? `${r.totalTokens} token` : 'tidak tersedia'}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
