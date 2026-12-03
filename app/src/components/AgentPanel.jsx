import React, { useState } from 'react';
import { UserPlus, Trash2, Users, X } from 'lucide-react';
import CharacterCustomizer from './CharacterCustomizer.jsx';
import SkillManager from './SkillManager.jsx';

export default function AgentPanel({
  agents,
  maxAgents,
  slots,
  onAddAgent,
  onDeleteAgent,
  onSelectSlot,
  selectedSlot,
  onPreviewAppearance,
  onSaveAppearance,
  onRefreshData,
  onClose,
}) {
  const [nama, setNama] = useState('');
  const [peran, setPeran] = useState('Agent AI');
  const [slotChoice, setSlotChoice] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleteWork, setDeleteWork] = useState(false);
  const [subTab, setSubTab] = useState('karakter');

  const isFull = agents.length >= maxAgents;
  const freeSlots = slots.filter((s) => !s.occupiedBy);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (isFull) {
      setError(`Batas maksimal ${maxAgents} agent tercapai.`);
      return;
    }
    try {
      await onAddAgent({ nama, peran, slotNama: slotChoice || null });
      setNama('');
      setPeran('Agent AI');
      setSlotChoice('');
    } catch (err) {
      setError(err.message || 'Gagal menambah agent.');
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        top: 64,
        right: 14,
        width: 295,
        maxHeight: 'calc(100vh - 140px)',
        overflowY: 'auto',
        background: 'rgba(255,255,255,0.95)',
        backdropFilter: 'blur(10px)',
        borderRadius: 12,
        padding: 12,
        boxShadow: '0 6px 24px rgba(0,0,0,0.14)',
        fontSize: 12,
        color: '#1e293b',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <Users size={15} /> Agent ({agents.length}/{maxAgents})
        </strong>
        <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
          <X size={15} />
        </button>
      </div>

      {/* Form Tambah Agent */}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid #e2e8f0' }}>
        <input
          type="text"
          placeholder="Nama agent baru..."
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          disabled={isFull}
          style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
        />
        <input
          type="text"
          placeholder="Peran (mis. Riset)"
          value={peran}
          onChange={(e) => setPeran(e.target.value)}
          disabled={isFull}
          style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
        />
        <select
          value={slotChoice}
          onChange={(e) => setSlotChoice(e.target.value)}
          disabled={isFull}
          style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
        >
          <option value="">Slot otomatis (prioritas dalam gedung)</option>
          {freeSlots.map((s) => (
            <option key={s.nama} value={s.nama}>
              {s.nama.replace('Slot_', '')} ({s.lantai_area})
            </option>
          ))}
        </select>

        {error && <div style={{ color: '#dc2626', fontSize: 11 }}>{error}</div>}
        {isFull && (
          <div style={{ color: '#b45309', fontSize: 11, background: '#fef3c7', padding: '5px 8px', borderRadius: 6 }}>
            Batas maksimal {maxAgents} agent aktif tercapai. Hapus agent untuk menambah baru.
          </div>
        )}

        <button
          type="submit"
          disabled={isFull || !nama.trim()}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: 'none',
            background: isFull || !nama.trim() ? '#94a3b8' : '#0f766e',
            color: '#fff',
            cursor: isFull || !nama.trim() ? 'not-allowed' : 'pointer',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
          }}
        >
          <UserPlus size={13} /> Tambah Agent
        </button>
      </form>

      {/* Daftar Agent */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {agents.map((a) => (
          <div
            key={a.id}
            onClick={() => onSelectSlot(a.slotNama)}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 8px',
              borderRadius: 7,
              border: selectedSlot === a.slotNama ? '1.5px solid #f59e0b' : '1px solid #e2e8f0',
              background: selectedSlot === a.slotNama ? '#fffbeb' : '#f8fafc',
              cursor: 'pointer',
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>{a.nama}</div>
              <div style={{ fontSize: 10, color: '#64748b' }}>
                {a.slotNama.replace('Slot_', '')} · {a.status}
              </div>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setDeleteWork(false);
                setConfirmDelete(a);
              }}
              title="Hapus agent"
              style={{ border: 'none', background: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>

      {/* Dialog Konfirmasi Hapus */}
      {confirmDelete && (
        <div
          style={{
            marginTop: 10,
            padding: 10,
            borderRadius: 8,
            background: '#fef2f2',
            border: '1px solid #fecaca',
          }}
        >
          <div style={{ fontWeight: 600, color: '#991b1b', marginBottom: 6 }}>
            Hapus agent "{confirmDelete.nama}"?
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, marginBottom: 8 }}>
            <input type="checkbox" checked={deleteWork} onChange={(e) => setDeleteWork(e.target.checked)} />
            Ikut hapus hasil kerja di folder proyek
          </label>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={async () => {
                await onDeleteAgent(confirmDelete.id, deleteWork);
                setConfirmDelete(null);
              }}
              style={{ flex: 1, padding: '5px', borderRadius: 6, border: 'none', background: '#dc2626', color: '#fff', cursor: 'pointer', fontWeight: 600 }}
            >
              Ya, Hapus
            </button>
            <button
              onClick={() => setConfirmDelete(null)}
              style={{ flex: 1, padding: '5px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
            >
              Batal
            </button>
          </div>
        </div>
      )}
      {/* Kustomisasi Karakter & Skill Agent Terpilih */}
      {selectedSlot && agents.find((a) => a.slotNama === selectedSlot) && (
        <div style={{ marginTop: 10 }}>
          <div style={{ display: 'flex', gap: 4 }}>
            {['karakter', 'skill'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSubTab(t)}
                style={{
                  flex: 1,
                  padding: '5px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  background: subTab === t ? '#1e293b' : '#f8fafc',
                  color: subTab === t ? '#fff' : '#334155',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {t === 'karakter' ? 'Karakter' : 'Skill'}
              </button>
            ))}
          </div>
          {subTab === 'karakter' ? (
            <CharacterCustomizer
              agent={agents.find((a) => a.slotNama === selectedSlot)}
              onPreviewChange={onPreviewAppearance}
              onSave={onSaveAppearance}
            />
          ) : (
            <SkillManager
              agent={agents.find((a) => a.slotNama === selectedSlot)}
              onRefresh={onRefreshData}
            />
          )}
        </div>
      )}
    </div>
  );
}
