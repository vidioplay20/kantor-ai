import React, { useEffect, useState } from 'react';
import { AlertTriangle, MessageSquare, Save, Send, Users, X } from 'lucide-react';

export default function ChatAndMeetingModal({ agents, teams, onFocusAgent, onClose }) {
  const [tab, setTab] = useState('chat');
  const [chatAgentId, setChatAgentId] = useState(agents[0]?.id || '');
  const [chatHistory, setChatHistory] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  // Rapat Tim
  const [projects, setProjects] = useState([]);
  const [topic, setTopic] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [leaderId, setLeaderId] = useState('');
  const [maxTurns, setMaxTurns] = useState(8); // ASUMSI: batas giliran = 8
  const [autoFocus, setAutoFocus] = useState(true);
  const [meetingHistory, setMeetingHistory] = useState([]);
  const [meetingRunning, setMeetingRunning] = useState(false);
  const [saveProjId, setSaveProjId] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!chatAgentId) return;
    fetch(`/api/chat/${chatAgentId}`).then((r) => r.json()).then((d) => setChatHistory(d.history || []));
  }, [chatAgentId]);

  useEffect(() => {
    fetch('/api/projects').then((r) => r.json()).then((d) => {
      setProjects(d.projects || []);
      if (d.projects?.[0]) setSaveProjId(d.projects[0].id);
    });
  }, []);

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setChatBusy(true);
    setMsg('');
    try {
      const res = await fetch(`/api/chat/${chatAgentId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: chatInput }),
      });
      const out = await res.json();
      if (!res.ok) setMsg(out.error);
      else {
        setChatHistory(out.history || []);
        setChatInput('');
      }
    } finally {
      setChatBusy(false);
    }
  };

  const handleNextTurn = async () => {
    setMsg('');
    setMeetingRunning(true);
    try {
      const res = await fetch('/api/meetings/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, participantIds: selectedIds, maxTurns, history: meetingHistory, leaderId: leaderId || null }),
      });
      const turn = await res.json();
      if (!res.ok) {
        setMsg(turn.error);
        return;
      }
      setMeetingHistory((prev) => [...prev, turn]);
      if (autoFocus && turn.slotNama) onFocusAgent?.(turn.slotNama);
    } finally {
      setMeetingRunning(false);
    }
  };

  const handleSaveMinutes = async () => {
    if (!saveProjId || meetingHistory.length === 0) return;
    const res = await fetch('/api/meetings/minutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: saveProjId, topic, history: meetingHistory }),
    });
    const out = await res.json();
    setMsg(res.ok ? `Notulen tersimpan: ${out.filePath}` : out.error);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ width: 680, maxWidth: '94vw', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 20px 50px rgba(0,0,0,0.25)', fontSize: 12, color: '#1e293b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setTab('chat')} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: tab === 'chat' ? '#1e293b' : '#f1f5f9', color: tab === 'chat' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <MessageSquare size={14} /> Chat Langsung
            </button>
            <button onClick={() => setTab('meeting')} style={{ padding: '6px 12px', borderRadius: 7, border: 'none', background: tab === 'meeting' ? '#1e293b' : '#f1f5f9', color: tab === 'meeting' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Users size={14} /> Ruang Rapat Tim
            </button>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        {msg && <div style={{ marginBottom: 10, padding: '6px 10px', borderRadius: 7, background: '#f1f5f9', border: '1px solid #cbd5e1', fontWeight: 500 }}>{msg}</div>}

        {tab === 'chat' ? (
          <div>
            <select value={chatAgentId} onChange={(e) => setChatAgentId(e.target.value)} style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginBottom: 8 }}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.nama} ({a.peran})</option>)}
            </select>
            <div style={{ height: 240, overflowY: 'auto', padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {chatHistory.map((m, idx) => (
                <div key={idx} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '80%', padding: '6px 10px', borderRadius: 8, background: m.role === 'user' ? '#1d4ed8' : '#fff', color: m.role === 'user' ? '#fff' : '#1e293b', border: m.role === 'user' ? 'none' : '1px solid #e2e8f0' }}>
                  <div>{m.content}</div>
                  {m.modelUsed && <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>{m.modelUsed}</div>}
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} style={{ display: 'flex', gap: 6 }}>
              <input type="text" placeholder="Ketik pesan ke agent..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
              <button type="submit" disabled={chatBusy} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Send size={13} /> Kirim
              </button>
            </form>
          </div>
        ) : (
          <div>
            <div style={{ padding: 7, borderRadius: 7, background: '#fef3c7', fontSize: 11, marginBottom: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
              <AlertTriangle size={14} color="#b45309" /> Peringatan: Rapat tim memanggil provider per giliran bicara dan memakai lebih banyak token.
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
              <input type="text" placeholder="Topik rapat..." value={topic} onChange={(e) => setTopic(e.target.value)} style={{ flex: 1, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
              <input type="number" min={1} max={20} value={maxTurns} onChange={(e) => setMaxTurns(Number(e.target.value))} title="Batas giliran" style={{ width: 65, padding: '5px', borderRadius: 6, border: '1px solid #cbd5e1' }} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
              {teams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const mIds = agents.filter((a) => a.timId === t.id).map((a) => a.id);
                    setSelectedIds(mIds);
                    if (t.leaderId) setLeaderId(t.leaderId);
                  }}
                  style={{ padding: '3px 8px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontSize: 10 }}
                >
                  Pilih Tim: {t.nama}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
              {agents.map((a) => (
                <label key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, padding: '2px 6px', borderRadius: 5, border: '1px solid #cbd5e1' }}>
                  <input type="checkbox" checked={selectedIds.includes(a.id)} onChange={(e) => setSelectedIds((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((x) => x !== a.id)))} />
                  {a.nama}
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                <input type="checkbox" checked={autoFocus} onChange={(e) => setAutoFocus(e.target.checked)} /> Fokus kamera ke pembicara
              </label>
              <button onClick={handleNextTurn} disabled={meetingRunning || !topic.trim() || selectedIds.length === 0 || meetingHistory.length >= maxTurns} style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: '#1d4ed8', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                {meetingRunning ? 'Berbicara...' : `Giliran Berikutnya (${meetingHistory.length}/${maxTurns})`}
              </button>
              <select value={saveProjId} onChange={(e) => setSaveProjId(e.target.value)} style={{ padding: '4px 6px', borderRadius: 5, border: '1px solid #cbd5e1', fontSize: 11 }}>
                <option value="">Proyek notulen...</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
              </select>
              <button onClick={handleSaveMinutes} disabled={!saveProjId || meetingHistory.length === 0} style={{ padding: '5px 10px', borderRadius: 6, border: 'none', background: '#0f766e', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Save size={12} /> Simpan Notulen
              </button>
            </div>
            <div style={{ maxHeight: 190, overflowY: 'auto', padding: 8, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              {meetingHistory.map((h, i) => (
                <div key={i} style={{ marginBottom: 6, fontSize: 11 }}>
                  <strong>{h.speakerName}{h.isModerator ? ' (Moderator)' : ''}:</strong> {h.content}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
