import { buildRouteSteps, FLOOR_Y } from './navGraph.js';

// ASUMSI: kecepatan jalan chibi ~ 0.30 unit/detik (proporsional terhadap tinggi karakter ~0.095)
export const WALK_SPEED = 0.30;
export const STAIR_SPEED = 0.24;
export const MAX_DT = 0.05;          // Batas delta agar tab tidak aktif tidak menyebabkan lompatan
export const MAX_FRAME_JUMP = 0.045; // Penjaga anti-teleport per frame

function angLerp(a, b, t) {
  const d = ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
}

export function areaToFloor(areaName) {
  if (areaName === 'Lantai2') return 2;
  if (areaName === 'Lantai1') return 1;
  return 0;
}

// Daftar tujuan santai terukur (tidak menembus furniture & unik)
export const HANGOUT_SPOTS = [
  { key: 'sofa_l2', x: -0.30, y: 0.464, z: 0.25, floor: 2, face: Math.PI * 0.5, endPose: 'sitting', label: 'Sofa Lantai 2', bub: 'Santai sebentar' },
  { key: 'taman_bench', x: 0.72, y: 0.0, z: -0.46, floor: 0, face: -Math.PI * 0.5, endPose: 'read', label: 'Taman Baca', bub: 'Baca referensi dulu' },
  { key: 'coffee_01', x: -0.44, y: 0.0, z: 0.78, floor: 0, face: Math.PI, endPose: 'coffee', label: 'Coffee Shop', bub: 'Ngopi dulu yuk!' },
  { key: 'coffee_02', x: -0.60, y: 0.0, z: 0.78, floor: 0, face: Math.PI, endPose: 'talking', label: 'Coffee Shop', bub: 'Gimana progresnya?' },
  { key: 'counter_l2', x: 0.14, y: 0.464, z: 0.06, floor: 2, face: -Math.PI * 0.3, endPose: 'talking', label: 'Konter Lantai 2', bub: 'Diskusi singkat' },
];

class AgentMotionStore {
  constructor() {
    this.states = new Map(); // agentId -> state menetap
    this.teleportErrors = [];
  }

  syncAgents(agents, slots) {
    const slotMap = new Map(slots.map((s) => [s.nama, s]));
    const validIds = new Set(agents.map((a) => a.id));

    for (const id of Array.from(this.states.keys())) {
      if (!validIds.has(id)) this.states.delete(id);
    }

    for (const ag of agents) {
      const slot = slotMap.get(ag.slotNama);
      if (!slot) continue;
      const home = {
        x: slot.posisi.x,
        y: FLOOR_Y[areaToFloor(slot.lantai_area)],
        z: -slot.posisi.y,
        floor: areaToFloor(slot.lantai_area),
        face: slot.rotasi_z || 0,
      };

      if (!this.states.has(ag.id)) {
        this.states.set(ag.id, {
          id: ag.id,
          nama: ag.nama,
          slotNama: ag.slotNama,
          x: home.x,
          y: home.y,
          z: home.z,
          floor: home.floor,
          face: home.face,
          faceT: home.face,
          pose: ag.status === 'bekerja' ? 'working' : 'sitting',
          targetEndPose: ag.status === 'bekerja' ? 'working' : 'sitting',
          phase: 0,
          speed: 0,
          home,
          locKey: 'home',
          spotLabel: null,
          spotBub: null,
          queue: [],
          wasWorking: ag.status === 'bekerja',
        });
      } else {
        const st = this.states.get(ag.id);
        st.home = home;
        const isWorking = ag.status === 'bekerja';
        if (isWorking && !st.wasWorking) {
          st.wasWorking = true;
          this.assignGoal(ag.id, { ...home, key: 'home', endPose: 'working', label: null, bub: null });
        } else if (!isWorking && st.wasWorking) {
          st.wasWorking = false;
          if (st.queue.length === 0 && st.locKey === 'home') {
            st.pose = 'sitting';
            st.targetEndPose = 'sitting';
          }
        }
      }
    }
  }

  assignGoal(agentId, dest) {
    const st = this.states.get(agentId);
    if (!st) return false;
    if (st.locKey === dest.key && st.queue.length === 0) return true;

    const route = buildRouteSteps(st, dest);
    if (!route) return false;

    const q = [];
    // Jika sedang duduk, tambahkan transisi berdiri dulu (0.45 detik)
    if (st.pose === 'sitting' || st.pose === 'working' || st.pose === 'read') {
      q.push({ t: 'stand_transition', elapsed: 0, dur: 0.45 });
    }
    q.push(...route);
    q.push({ t: 'arrive', dest });

    st.queue = q;
    st.locKey = dest.key;
    st.spotLabel = dest.label || null;
    st.spotBub = dest.bub || null;
    st.targetEndPose = dest.endPose || 'sitting';
    return true;
  }

  triggerIdleRotation(tickIndex) {
    const all = Array.from(this.states.values());
    const occupiedSpots = new Set();
    for (const st of all) {
      if (st.locKey !== 'home') occupiedSpots.add(st.locKey);
    }

    const idleReady = all.filter((st) => !st.wasWorking && st.queue.length === 0);
    if (idleReady.length === 0) return;

    const chosen = idleReady[tickIndex % idleReady.length];
    if (chosen.locKey !== 'home') {
      this.assignGoal(chosen.id, { ...chosen.home, key: 'home', endPose: 'sitting', label: null, bub: null });
      return;
    }

    const freeSpots = HANGOUT_SPOTS.filter((sp) => !occupiedSpots.has(sp.key));
    if (freeSpots.length === 0) return;
    const spot = freeSpots[tickIndex % freeSpots.length];
    this.assignGoal(chosen.id, spot);
  }

  stepAll(rawDelta, traceCallback = null) {
    const dt = Math.min(Math.max(rawDelta, 0), MAX_DT);
    const all = Array.from(this.states.values());

    for (const st of all) {
      const ox = st.x;
      const oy = st.y;
      const oz = st.z;

      if (st.queue.length > 0) {
        const cmd = st.queue[0];

        if (cmd.t === 'stand_transition') {
          st.pose = 'standing_up';
          st.speed = 0;
          cmd.elapsed += dt;
          if (cmd.elapsed >= cmd.dur) {
            st.queue.shift();
          }
        } else if (cmd.t === 'walk' || cmd.t === 'stairs') {
          st.pose = cmd.t === 'stairs' ? `stairs_${cmd.dir}` : 'walk';
          if (cmd.t === 'stairs') st.floor = 'stairs';

          // Cek jarak ke agent lain di lantai sama untuk menghindari tembus (tunggu sebentar)
          let blockedByOther = false;
          if (cmd.t === 'walk' && cmd.pts.length > 0) {
            const nxt = cmd.pts[0];
            const dirX = nxt.x - st.x;
            const dirZ = nxt.z - st.z;
            const len = Math.hypot(dirX, dirZ) || 1;
            for (const other of all) {
              if (other.id === st.id || other.floor !== st.floor) continue;
              const dx = other.x - st.x;
              const dz = other.z - st.z;
              const d = Math.hypot(dx, dz);
              const dot = (dx * dirX + dz * dirZ) / len;
              if (d < 0.060 && dot > 0.65 && other.queue.length > 0) {
                blockedByOther = true;
                break;
              }
            }
          }

          if (!blockedByOther) {
            const spd = cmd.t === 'stairs' ? STAIR_SPEED : WALK_SPEED;
            st.speed = spd;
            let mv = spd * dt;
            while (mv > 0 && cmd.pts.length > 0) {
              const p = cmd.pts[0];
              const dx = p.x - st.x;
              const dy = (p.y ?? st.y) - st.y;
              const dz = p.z - st.z;
              const d = Math.hypot(dx, dy, dz);
              if (Math.hypot(dx, dz) > 0.004) {
                st.faceT = Math.atan2(dx, dz);
              }
              if (d <= mv) {
                st.x = p.x;
                st.y = p.y ?? st.y;
                st.z = p.z;
                cmd.pts.shift();
                mv -= d;
              } else {
                const ratio = mv / d;
                st.x += dx * ratio;
                st.y += dy * ratio;
                st.z += dz * ratio;
                mv = 0;
              }
            }
            st.phase += dt * 9.0;
          } else {
            st.speed = 0;
          }

          if (cmd.pts.length === 0) {
            if (cmd.t === 'stairs') st.floor = cmd.toFloor;
            else st.floor = cmd.floor;
            st.queue.shift();
          }
        } else if (cmd.t === 'arrive') {
          st.x = cmd.dest.x;
          st.y = cmd.dest.y;
          st.z = cmd.dest.z;
          st.floor = cmd.dest.floor;
          st.faceT = cmd.dest.face ?? st.faceT;
          st.pose = st.targetEndPose;
          st.speed = 0;
          st.queue.shift();
        }
      } else {
        st.speed = 0;
      }

      st.face = angLerp(st.face, st.faceT, 0.18);

      // Penjaga anti-teleport
      const jump = Math.hypot(st.x - ox, st.y - oy, st.z - oz);
      if (jump > MAX_FRAME_JUMP) {
        this.teleportErrors.push({
          agent: st.nama,
          from: { x: ox, y: oy, z: oz },
          to: { x: st.x, y: st.y, z: st.z },
          jump,
        });
      }

      if (traceCallback) traceCallback(st);
    }
  }
}

export const agentMotionStore = new AgentMotionStore();
