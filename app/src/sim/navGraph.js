// Graf navigasi A* per lantai (floor 0=Trotoar, 1=Lantai 1, 2=Lantai 2) + segmen tangga & pintu terukur dari gedung_lengkap.blend

export const FLOOR_Y = { 0: 0.0, 1: 0.064, 2: 0.464 };

// Titik transisi terukur dari gedung_lengkap.blend
export const DOOR_IN = { x: -0.19, y: 0.064, z: 0.42, floor: 1 };
export const DOOR_OUT = { x: -0.19, y: 0.0, z: 0.56, floor: 0 };

// 13 anak tangga terukur + dasar Lt.1 + puncak Lt.2 (Three.js Y-up)
export const STAIR_BASE = { x: -0.245, y: 0.064, z: -0.04, floor: 1 };
export const STAIR_TOP = { x: -0.02, y: 0.464, z: -0.245, floor: 2 };
export const STAIR_CURVE = [
  { x: -0.245, y: 0.064, z: -0.04 },
  { x: -0.290, y: 0.093, z: -0.148 },
  { x: -0.317, y: 0.121, z: -0.160 },
  { x: -0.335, y: 0.150, z: -0.181 },
  { x: -0.344, y: 0.178, z: -0.210 },
  { x: -0.345, y: 0.207, z: -0.263 },
  { x: -0.339, y: 0.235, z: -0.300 },
  { x: -0.324, y: 0.264, z: -0.324 },
  { x: -0.300, y: 0.293, z: -0.339 },
  { x: -0.263, y: 0.321, z: -0.345 },
  { x: -0.210, y: 0.350, z: -0.344 },
  { x: -0.181, y: 0.378, z: -0.335 },
  { x: -0.160, y: 0.407, z: -0.317 },
  { x: -0.148, y: 0.435, z: -0.290 },
  { x: -0.020, y: 0.464, z: -0.245 },
];

// ASUMSI: ukuran sel grid 0.06 (sekitar 1.25x diameter bahu chibi)
const GRID_STEP = 0.06;

function isBlocked(floor, x, z) {
  if (floor === 2) {
    if (x < -0.42 || x > 0.45 || z < -0.42 || z > 0.45) return true;
    // Lubang tangga & pagar (kecuali pintu keluar di X > -0.05, Z in [-0.30, -0.19])
    if (x < -0.05 && z < -0.05) return true;
    // Konter L2 & Sofa L2
    if (x > -0.06 && x < 0.13 && z > -0.03 && z < 0.13) return true;
    if (x > -0.35 && x < -0.25 && z > 0.16 && z < 0.34) return true;
    return false;
  }
  if (floor === 1) {
    if (x < -0.42 || x > 0.45 || z < -0.42 || z > 0.45) return true;
    // Zona tangga spiral (kecuali pintu masuk di Z > -0.08, X in [-0.30, -0.19])
    if (x < -0.07 && z < -0.07) return true;
    return false;
  }
  // floor === 0 (Trotoar depan)
  if (x < -0.82 || x > 0.88 || z < -0.82 || z > 0.86) return true;
  // Gedung utama
  if (x > -0.50 && x < 0.50 && z > -0.50 && z < 0.50) return true;
  // Kios Coffee Shop
  if (x > -0.62 && x < -0.42 && z > 0.52 && z < 0.64) return true;
  return false;
}

function toGrid(v) {
  return Math.round(v / GRID_STEP);
}
function toWorld(g) {
  return g * GRID_STEP;
}

export function astarFloor(floor, sx, sz, tx, tz) {
  const start = [toGrid(sx), toGrid(sz)];
  const goal = [toGrid(tx), toGrid(tz)];
  if (start[0] === goal[0] && start[1] === goal[1]) {
    return [{ x: tx, y: FLOOR_Y[floor], z: tz, floor }];
  }

  const key = (gx, gz) => `${gx},${gz}`;
  const open = new Map([[key(start[0], start[1]), { gx: start[0], gz: start[1], g: 0, f: Math.hypot(goal[0] - start[0], goal[1] - start[1]) }]]);
  const cameFrom = new Map();
  const closed = new Set();
  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
  ];

  let iter = 0;
  while (open.size > 0 && iter++ < 1500) {
    let bestK = null;
    let best = null;
    for (const [k, v] of open) {
      if (!best || v.f < best.f) {
        best = v;
        bestK = k;
      }
    }
    if (best.gx === goal[0] && best.gz === goal[1]) {
      const pts = [];
      let curK = bestK;
      while (curK) {
        const [cx, cz] = curK.split(',').map(Number);
        pts.push({ x: toWorld(cx), y: FLOOR_Y[floor], z: toWorld(cz), floor });
        curK = cameFrom.get(curK);
      }
      pts.reverse();
      if (pts.length > 0) {
        pts[0] = { x: sx, y: FLOOR_Y[floor], z: sz, floor };
        pts[pts.length - 1] = { x: tx, y: FLOOR_Y[floor], z: tz, floor };
      }
      return pts;
    }

    open.delete(bestK);
    closed.add(bestK);

    for (const [dx, dz, cost] of dirs) {
      const nx = best.gx + dx;
      const nz = best.gz + dz;
      const nk = key(nx, nz);
      if (closed.has(nk)) continue;
      const wx = toWorld(nx);
      const wz = toWorld(nz);
      // Izinkan sel tujuan atau sel awal meski dekat furniture
      const isGoalCell = nx === goal[0] && nz === goal[1];
      if (!isGoalCell && isBlocked(floor, wx, wz)) continue;

      const ng = best.g + cost;
      const prev = open.get(nk);
      if (!prev || ng < prev.g) {
        cameFrom.set(nk, bestK);
        open.set(nk, { gx: nx, gz: nz, g: ng, f: ng + Math.hypot(goal[0] - nx, goal[1] - nz) });
      }
    }
  }
  return null; // Tidak ada jalur
}

// Bangun antrean langkah lengkap antar lantai (melalui tangga & pintu, tidak pernah melompat)
export function buildRouteSteps(from, to) {
  const steps = [];
  let cur = { x: from.x, y: from.y, z: from.z, floor: from.floor };

  const pushWalk = (target) => {
    const pts = astarFloor(cur.floor, cur.x, cur.z, target.x, target.z);
    if (!pts) return false;
    steps.push({ t: 'walk', pts, floor: cur.floor });
    cur = { x: target.x, y: FLOOR_Y[cur.floor], z: target.z, floor: cur.floor };
    return true;
  };

  // Jika sedang di atas tangga (floor === 'stairs'), selesaikan keluar ke lantai tujuan terdekat dulu
  if (cur.floor === 'stairs') {
    const goUp = to.floor >= 2;
    const stairPts = goUp ? STAIR_CURVE : [...STAIR_CURVE].reverse();
    // Cari titik kurva terdekat dari posisi saat ini
    let bestIdx = 0;
    let bestD = Infinity;
    stairPts.forEach((p, i) => {
      const d = Math.hypot(p.x - cur.x, p.y - cur.y, p.z - cur.z);
      if (d < bestD) { bestD = d; bestIdx = i; }
    });
    steps.push({ t: 'stairs', pts: stairPts.slice(bestIdx), dir: goUp ? 'up' : 'down', toFloor: goUp ? 2 : 1 });
    const endPt = stairPts[stairPts.length - 1];
    cur = { x: endPt.x, y: endPt.y, z: endPt.z, floor: goUp ? 2 : 1 };
  }

  // Lantai 2 -> Lantai 1 atau Trotoar
  if (cur.floor === 2 && to.floor < 2) {
    if (!pushWalk(STAIR_TOP)) return null;
    steps.push({ t: 'stairs', pts: [...STAIR_CURVE].reverse(), dir: 'down', toFloor: 1 });
    cur = { ...STAIR_BASE };
  }
  // Lantai 1 -> Trotoar
  if (cur.floor === 1 && to.floor === 0) {
    if (!pushWalk(DOOR_IN)) return null;
    steps.push({ t: 'walk', pts: [DOOR_IN, DOOR_OUT], floor: 0 });
    cur = { ...DOOR_OUT };
  }
  // Trotoar -> Lantai 1 atau Lantai 2
  if (cur.floor === 0 && to.floor > 0) {
    if (!pushWalk(DOOR_OUT)) return null;
    steps.push({ t: 'walk', pts: [DOOR_OUT, DOOR_IN], floor: 1 });
    cur = { ...DOOR_IN };
  }
  // Lantai 1 -> Lantai 2
  if (cur.floor === 1 && to.floor === 2) {
    if (!pushWalk(STAIR_BASE)) return null;
    steps.push({ t: 'stairs', pts: [...STAIR_CURVE], dir: 'up', toFloor: 2 });
    cur = { ...STAIR_TOP };
  }

  if (!pushWalk(to)) return null;
  return steps;
}
