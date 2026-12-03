import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import ChibiAvatar from './ChibiAvatar.jsx';
import { agentMotionStore } from '../sim/agentMotionStore.js';

export function blenderToThree(pos) {
  return [pos.x, pos.z, -pos.y];
}

const IDLE_TALKS = [
  'Kopi dulu yuk!',
  'Konteks aman nih',
  'Lanjut baca buku',
  'Nunggu tugas baru',
  'Siap kerja!',
];

function AgentActor({ agent, idx, team, isHovered, isPinned, onTogglePin, bubTick }) {
  const groupRef = useRef();
  const [badgePose, setBadgePose] = useState('sitting');
  const [spotLabel, setSpotLabel] = useState(null);
  const [spotBub, setSpotBub] = useState(null);

  useFrame(() => {
    const st = agentMotionStore.states.get(agent.id);
    if (!st || !groupRef.current) return;
    // Perbarui posisi & arah hadap langsung dari state gerak menetap (tanpa props React!)
    groupRef.current.position.set(st.x, st.y, st.z);
    groupRef.current.rotation.y = st.face;
    if (st.pose !== badgePose) setBadgePose(st.pose);
    if (st.spotLabel !== spotLabel) setSpotLabel(st.spotLabel);
    if (st.spotBub !== spotBub) setSpotBub(st.spotBub);
  });

  let ic = 'zZ';
  let icBg = 'rgba(255,255,255,0.16)';
  if (agent.status === 'gagal') { ic = '!'; icBg = '#C2482F'; }
  else if (agent.status === 'bekerja') { ic = '⌨'; icBg = '#1E8C7A'; }
  else if (badgePose === 'coffee') { ic = '☕'; }
  else if (badgePose === 'read') { ic = '📖'; }
  else if (badgePose === 'stairs_up' || badgePose === 'stairs_down' || badgePose === 'walk') { ic = '•'; }
  else if (badgePose === 'talking') { ic = '💬'; }

  const showBubble =
    !isHovered &&
    !isPinned &&
    (agent.status === 'bekerja' || spotLabel) &&
    (idx + bubTick) % 5 === 0;
  const bubbleText = agent.status === 'bekerja'
    ? `Mengerjakan ${agent.tugasAktif || 'tugas'}`
    : spotBub || IDLE_TALKS[(idx + bubTick) % IDLE_TALKS.length];

  return (
    <group ref={groupRef}>
      <ChibiAvatar agentId={agent.id} appearance={agent.appearance} />

      <Html position={[0, 0.125, 0]} center distanceFactor={2.4} style={{ pointerEvents: 'auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          {showBubble && (
            <div
              style={{
                pointerEvents: 'none',
                font: '600 10px/1.25 system-ui, sans-serif',
                color: '#1F2A28',
                background: agent.status === 'bekerja' ? '#DDF5EE' : '#fff',
                borderRadius: 10,
                padding: '4px 8px',
                maxWidth: 160,
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                textAlign: 'center',
                whiteSpace: 'nowrap',
              }}
            >
              {bubbleText}
            </div>
          )}

          {(isHovered || isPinned) && (
            <div
              style={{
                pointerEvents: 'none',
                font: '700 10.5px/1.35 system-ui, sans-serif',
                color: agent.status === 'gagal' ? '#FFE3DF' : '#F6EAC9',
                background: 'rgba(10, 34, 29, 0.96)',
                border: `1px solid ${agent.status === 'gagal' ? '#E46F68' : agent.status === 'bekerja' ? '#5FC7B4' : '#D9AE4E'}`,
                borderRadius: 10,
                padding: '6px 9px',
                maxWidth: 210,
                boxShadow: '0 5px 18px rgba(0,0,0,0.42)',
                textAlign: 'center',
              }}
            >
              {agent.status === 'menganggur' && !agent.progress ? (
                <span>zzZZ · Menganggur{spotLabel ? ` (${spotLabel})` : ''}</span>
              ) : (
                <>
                  <div>{agent.status}{agent.progress ? ` · ${agent.progress}` : ''}</div>
                  {agent.tugasAktif && <div style={{ fontWeight: 500, fontSize: 9.5, opacity: 0.9 }}>{agent.tugasAktif}</div>}
                </>
              )}
            </div>
          )}

          <div
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin?.(agent.slotNama);
            }}
            style={{
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              font: '600 10.5px/1 system-ui, sans-serif',
              color: '#fff',
              background: 'rgba(22, 40, 38, 0.88)',
              padding: '3px 7px 3px 4px',
              borderRadius: 999,
              whiteSpace: 'nowrap',
              border: isPinned ? '1.5px solid #F3C55B' : `1.5px solid ${team ? team.color : 'transparent'}`,
              userSelect: 'none',
            }}
          >
            <span
              style={{
                display: 'inline-grid',
                placeItems: 'center',
                minWidth: 16,
                height: 15,
                borderRadius: 999,
                background: icBg,
                fontSize: 9.5,
                padding: '0 3px',
              }}
            >
              {ic}
            </span>
            <span>{agent.nama}</span>
            {agent.nama === 'Leader' && (
              <span style={{ background: '#F3C55B', color: '#2A1F05', borderRadius: 999, padding: '1px 5px', fontSize: 8.5, fontWeight: 800 }}>
                ★ LEADER
              </span>
            )}
          </div>
        </div>
      </Html>
    </group>
  );
}

export default function AgentLabels({
  agents,
  teams = [],
  teamFilter = 'all',
  hoveredSlot,
  pinnedSlot,
  onTogglePin,
}) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const [bubTick, setBubTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setBubTick((t) => t + 1), 6500);
    return () => clearInterval(iv);
  }, []);

  return (
    <group name="Agent_Labels_And_Dynamic_Chars">
      {agents.map((agent, idx) => {
        if (teamFilter !== 'all' && agent.timId !== teamFilter) return null;
        const team = agent.timId ? teamMap.get(agent.timId) : null;
        return (
          <AgentActor
            key={agent.id}
            agent={agent}
            idx={idx}
            team={team}
            isHovered={hoveredSlot === agent.slotNama}
            isPinned={pinnedSlot === agent.slotNama}
            onTogglePin={onTogglePin}
            bubTick={bubTick}
          />
        );
      })}
    </group>
  );
}
