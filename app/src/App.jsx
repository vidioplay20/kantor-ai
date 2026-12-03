import React, { useCallback, useEffect, useState } from 'react';
import { Camera, Play, Square, RotateCcw, Sun, Sunset, Moon, Users, Sparkles, UserCog, Settings, Layers, FolderKanban, Activity, GitBranch, MessageSquare, Download } from 'lucide-react';
import Scene3D, { CAMERA_ANGLES } from './components/Scene3D.jsx';
import AgentPanel from './components/AgentPanel.jsx';
import ProviderSettingsModal from './components/ProviderSettingsModal.jsx';
import TeamManagerModal from './components/TeamManagerModal.jsx';
import ProjectTaskModal from './components/ProjectTaskModal.jsx';
import ActivityAndTokenModal from './components/ActivityAndTokenModal.jsx';
import KnowledgeWorkflowModal from './components/KnowledgeWorkflowModal.jsx';
import ChatAndMeetingModal from './components/ChatAndMeetingModal.jsx';
import TurRecorderButton from './components/TurRecorderButton.jsx';
import NotificationBar from './components/NotificationBar.jsx';
import { blenderToThree } from './components/AgentLabels.jsx';
import { LIGHTING_PRESETS } from './config/lighting.js';

export default function App() {
  const [activeAngle, setActiveAngle] = useState('reset');
  const [angleTrigger, setAngleTrigger] = useState(0);
  const [tourActive, setTourActive] = useState(false);
  const [tourSpeed, setTourSpeed] = useState(0.3); // ASUMSI: 0.3 rad/s
  const [mood, setMood] = useState('siang');
  const [pedestriansOn, setPedestriansOn] = useState(true);
  const [highlightOn, setHighlightOn] = useState(true);
  const [selectedAgent, setSelectedAgent] = useState(null);

  const [agents, setAgents] = useState([]);
  const [maxAgents, setMaxAgents] = useState(12);
  const [teams, setTeams] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [teamFilter, setTeamFilter] = useState('all');
  const [slots, setSlots] = useState([]);
  const [hoveredSlot, setHoveredSlot] = useState(null);
  const [pinnedSlot, setPinnedSlot] = useState(null);
  const [showAgentPanel, setShowAgentPanel] = useState(true);
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showKbWfModal, setShowKbWfModal] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [quality, setQuality] = useState('sedang');
  const [hideLabelsInRecord, setHideLabelsInRecord] = useState(false);
  const [isRecordingTur, setIsRecordingTur] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [focusTarget, setFocusTarget] = useState(null);

  const refreshData = useCallback(async () => {
    try {
      const [aRes, sRes, tRes, nRes] = await Promise.all([
        fetch('/api/agents'),
        fetch('/api/slots'),
        fetch('/api/teams'),
        fetch('/api/notifications'),
      ]);
      if (aRes.ok) {
        const aData = await aRes.json();
        setAgents(aData.agents || []);
        setMaxAgents(aData.maxAgents || 12);
      }
      if (sRes.ok) setSlots(await sRes.json());
      if (tRes.ok) {
        const tData = await tRes.json();
        setTeams(tData.teams || []);
        setTemplates(tData.templates || []);
      }
      if (nRes.ok) setNotifications((await nRes.json()).notifications || []);
    } catch {
      // Server lokal belum aktif saat build/preview statis
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleAddAgent = async (payload) => {
    const res = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal menambah agent');
    await refreshData();
  };

  const handleDeleteAgent = async (id, deleteWork) => {
    const res = await fetch(`/api/agents/${id}?deleteWork=${deleteWork}`, { method: 'DELETE' });
    if (res.ok) {
      setSelectedAgent(null);
      setPinnedSlot(null);
      await refreshData();
    }
  };

  const handlePreviewAppearance = (agentId, nextApp) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, appearance: { ...nextApp, customized: true } } : a))
    );
  };

  const handleSaveAppearance = async (agentId, appearance) => {
    const res = await fetch(`/api/agents/${agentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appearance }),
    });
    if (res.ok) await refreshData();
  };

  const handleSelectFromScene = (sel) => {
    setSelectedAgent(sel);
    if (sel?.slotName) {
      setPinnedSlot((prev) => (prev === sel.slotName ? null : sel.slotName));
    }
  };

  const triggerAngle = (key) => {
    setTourActive(false);
    setActiveAngle(key);
    setAngleTrigger((n) => n + 1);
  };

  // Pintasan keyboard hanya R untuk Reset Kamera
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'r' || e.key === 'R') {
        triggerAngle('reset');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <Scene3D
        activeAngle={activeAngle}
        angleTrigger={angleTrigger}
        tourActive={tourActive}
        tourSpeed={tourSpeed}
        onStopTour={() => setTourActive(false)}
        mood={mood}
        pedestriansOn={pedestriansOn}
        highlightOn={highlightOn}
        selectedAgent={selectedAgent}
        onSelectAgent={handleSelectFromScene}
        agents={agents}
        teams={teams}
        teamFilter={teamFilter}
        slots={slots}
        hoveredSlot={hoveredSlot}
        onHoverAgent={setHoveredSlot}
        pinnedSlot={pinnedSlot}
        onTogglePin={(slotName) => setPinnedSlot((prev) => (prev === slotName ? null : slotName))}
        focusTarget={focusTarget}
        quality={quality}
        hideLabels={isRecordingTur && hideLabelsInRecord}
      />

      {/* Bilah Atas: Suasana, Sakelar Pejalan, & Sorot Agent */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'center',
          background: 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(8px)',
          padding: '8px 12px',
          borderRadius: 12,
          boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
          fontSize: 12,
        }}
      >
        <strong style={{ color: '#0f172a', marginRight: 4 }}>Kantor AI</strong>
        {Object.entries(LIGHTING_PRESETS).map(([key, cfg]) => (
          <button
            key={key}
            onClick={() => setMood(key)}
            style={{
              padding: '5px 9px',
              borderRadius: 7,
              border: '1px solid #cbd5e1',
              background: mood === key ? '#1e293b' : '#fff',
              color: mood === key ? '#fff' : '#1e293b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontWeight: 500,
            }}
          >
            {key === 'siang' && <Sun size={13} />}
            {key === 'sore' && <Sunset size={13} />}
            {key === 'malam' && <Moon size={13} />}
            {cfg.label}
          </button>
        ))}

        <div style={{ width: 1, height: 18, background: '#cbd5e1' }} />

        <button
          onClick={() => setPedestriansOn((v) => !v)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: pedestriansOn ? '#0f766e' : '#fff',
            color: pedestriansOn ? '#fff' : '#475569',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <Users size={13} /> Pejalan: {pedestriansOn ? 'Aktif' : 'Mati'}
        </button>

        <button
          onClick={() => setHighlightOn((v) => !v)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: highlightOn ? '#d97706' : '#fff',
            color: highlightOn ? '#fff' : '#475569',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <Sparkles size={13} /> Sorot Agent: {highlightOn ? 'Aktif' : 'Mati'}
        </button>

        {selectedAgent && (
          <span style={{ color: '#b45309', fontWeight: 600 }}>
            Terpilih: {selectedAgent.slotName.replace('Slot_', '')}
          </span>
        )}

        <div style={{ width: 1, height: 18, background: '#cbd5e1' }} />

        <button
          onClick={() => setShowAgentPanel((v) => !v)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: showAgentPanel ? '#1e293b' : '#fff',
            color: showAgentPanel ? '#fff' : '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <UserCog size={13} /> Agent ({agents.length}/{maxAgents})
        </button>

        <button
          onClick={() => setShowTeamModal(true)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <Layers size={13} /> Tim ({teams.length})
        </button>

        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
        >
          <option value="all">Semua Tim</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.nama}</option>
          ))}
        </select>

        <button
          onClick={() => setShowProjectModal(true)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <FolderKanban size={13} /> Proyek & Tugas
        </button>

        <button
          onClick={() => setShowActivityModal(true)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <Activity size={13} /> Log & Token
        </button>

        <NotificationBar
          notifications={notifications}
          onFocusAgent={(slotName) => {
            const s = slots.find((sl) => sl.nama === slotName);
            setSelectedAgent({ slotName });
            setPinnedSlot(slotName);
            if (s) setFocusTarget({ position: blenderToThree(s.posisi), ts: Date.now() });
          }}
          onMarkAllRead={async () => {
            await fetch('/api/notifications/read-all', { method: 'POST' });
            await refreshData();
          }}
        />

        <button
          onClick={() => setShowKbWfModal(true)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <GitBranch size={13} /> Pengetahuan & Alur
        </button>

        <button
          onClick={() => setShowChatModal(true)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <MessageSquare size={13} /> Chat & Rapat
        </button>

        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value)}
          title="Kualitas Grafis"
          style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
        >
          <option value="rendah">Grafis: Rendah</option>
          <option value="sedang">Grafis: Sedang</option>
          <option value="tinggi">Grafis: Tinggi</option>
        </select>

        <button
          onClick={async () => {
            const res = await fetch('/api/config/export');
            if (!res.ok) return;
            const blob = new Blob([await res.text()], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'konfigurasi_kantor_ai.json';
            a.click();
            URL.revokeObjectURL(url);
          }}
          title="Ekspor Konfigurasi (tanpa API key)"
          style={{ padding: '5px 8px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', color: '#1e293b', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}
        >
          <Download size={12} /> Ekspor
        </button>

        <button
          onClick={() => setShowProviderModal(true)}
          style={{
            padding: '5px 9px',
            borderRadius: 7,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#1e293b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 500,
          }}
        >
          <Settings size={13} /> Provider AI
        </button>
      </div>

      {showProviderModal && <ProviderSettingsModal onClose={() => setShowProviderModal(false)} />}
      {showTeamModal && (
        <TeamManagerModal
          teams={teams}
          templates={templates}
          agents={agents}
          maxAgents={maxAgents}
          onRefresh={refreshData}
          onClose={() => setShowTeamModal(false)}
        />
      )}
      {showProjectModal && (
        <ProjectTaskModal
          agents={agents}
          onRefresh={refreshData}
          onClose={() => setShowProjectModal(false)}
        />
      )}
      {showActivityModal && (
        <ActivityAndTokenModal onClose={() => setShowActivityModal(false)} />
      )}
      {showKbWfModal && (
        <KnowledgeWorkflowModal
          agents={agents}
          teams={teams}
          onRefresh={refreshData}
          onClose={() => setShowKbWfModal(false)}
        />
      )}
      {showChatModal && (
        <ChatAndMeetingModal
          agents={agents}
          teams={teams}
          onFocusAgent={(slotName) => {
            const s = slots.find((sl) => sl.nama === slotName);
            setSelectedAgent({ slotName });
            setPinnedSlot(slotName);
            if (s) setFocusTarget({ position: blenderToThree(s.posisi), ts: Date.now() });
          }}
          onClose={() => setShowChatModal(false)}
        />
      )}

      {showAgentPanel && (
        <AgentPanel
          agents={agents}
          maxAgents={maxAgents}
          slots={slots}
          onAddAgent={handleAddAgent}
          onDeleteAgent={handleDeleteAgent}
          onSelectSlot={(slotName) => setSelectedAgent({ slotName })}
          selectedSlot={selectedAgent?.slotName}
          onPreviewAppearance={handlePreviewAppearance}
          onSaveAppearance={handleSaveAppearance}
          onRefreshData={refreshData}
          onClose={() => setShowAgentPanel(false)}
        />
      )}

      {/* Bilah Kontrol Kamera & Tur 360 */}
      <div
        style={{
          position: 'absolute',
          bottom: 16,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          alignItems: 'center',
          background: 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(8px)',
          padding: '8px 12px',
          borderRadius: 12,
          boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
          fontSize: 12,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600, color: '#334155', marginRight: 4 }}>
          <Camera size={14} /> Sudut:
        </span>
        {Object.entries(CAMERA_ANGLES).map(([key, cfg]) => (
          <button
            key={key}
            onClick={() => triggerAngle(key)}
            style={{
              padding: '5px 9px',
              borderRadius: 7,
              border: '1px solid #cbd5e1',
              background: activeAngle === key && !tourActive ? '#1e293b' : '#fff',
              color: activeAngle === key && !tourActive ? '#fff' : '#1e293b',
              cursor: 'pointer',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {key === 'reset' && <RotateCcw size={12} />}
            {cfg.label}
          </button>
        ))}

        <div style={{ width: 1, height: 20, background: '#cbd5e1', margin: '0 4px' }} />

        <button
          onClick={() => setTourActive((v) => !v)}
          style={{
            padding: '5px 10px',
            borderRadius: 7,
            border: 'none',
            background: tourActive ? '#dc2626' : '#0f766e',
            color: '#fff',
            cursor: 'pointer',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          {tourActive ? <Square size={12} /> : <Play size={12} />}
          {tourActive ? 'Hentikan Tur 360' : 'Tur 360'}
        </button>

        <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#475569' }}>
          Kecepatan:
          <input
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={tourSpeed}
            onChange={(e) => setTourSpeed(parseFloat(e.target.value))}
            style={{ width: 70 }}
          />
        </label>

        <div style={{ width: 1, height: 20, background: '#cbd5e1', margin: '0 4px' }} />

        <TurRecorderButton
          hideUI={hideLabelsInRecord}
          onToggleHideUI={setHideLabelsInRecord}
          onStartRecordTur={() => {
            setIsRecordingTur(true);
            setTourSpeed(0.3);
            setTourActive(true);
          }}
          onStopRecordTur={() => {
            setTourActive(false);
            setIsRecordingTur(false);
          }}
        />
      </div>
    </div>
  );
}
