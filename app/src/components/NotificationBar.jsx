import React, { useState } from 'react';
import { Bell, Volume2, VolumeX } from 'lucide-react';

export default function NotificationBar({ notifications, onFocusAgent, onMarkAllRead }) {
  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const unread = notifications.filter((n) => !n.read).length;
  const latest = notifications[0];

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => {
          setOpen((v) => !v);
          if (!open && unread > 0) onMarkAllRead?.();
        }}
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
        <Bell size={13} />
        {unread > 0 && (
          <span style={{ background: '#dc2626', color: '#fff', borderRadius: 99, padding: '0 5px', fontSize: 10 }}>
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 34,
            right: 0,
            width: 280,
            maxHeight: 320,
            overflowY: 'auto',
            background: '#fff',
            borderRadius: 10,
            boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
            border: '1px solid #e2e8f0',
            padding: 10,
            zIndex: 40,
            fontSize: 11,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong>Notifikasi ({notifications.length})</strong>
            <button onClick={() => setSoundOn((v) => !v)} title="Suara opsional" style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#475569' }}>
              {soundOn ? <Volume2 size={13} /> : <VolumeX size={13} />}
            </button>
          </div>
          {notifications.length === 0 && <div style={{ color: '#64748b' }}>Belum ada notifikasi.</div>}
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (n.slotNama) onFocusAgent?.(n.slotNama);
                setOpen(false);
              }}
              style={{
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                marginBottom: 4,
                cursor: n.slotNama ? 'pointer' : 'default',
                background: n.kind === 'tugas_gagal' || n.kind === 'batas_token' ? '#fef2f2' : '#f8fafc',
              }}
            >
              <div style={{ fontWeight: 600 }}>{n.title}</div>
              <div style={{ color: '#475569', fontSize: 10 }}>{n.message}</div>
            </div>
          ))}
        </div>
      )}

      {/* Toast singkat untuk notifikasi terbaru yang belum dibaca */}
      {latest && !latest.read && !open && (
        <div
          onClick={() => {
            if (latest.slotNama) onFocusAgent?.(latest.slotNama);
            onMarkAllRead?.();
          }}
          style={{
            position: 'fixed',
            bottom: 70,
            right: 16,
            background: '#0f172a',
            color: '#fff',
            padding: '8px 12px',
            borderRadius: 8,
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            fontSize: 11,
            cursor: 'pointer',
            zIndex: 45,
          }}
        >
          <strong>{latest.title}</strong>: {latest.message}
        </div>
      )}
    </div>
  );
}
