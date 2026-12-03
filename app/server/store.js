import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SLOTS_SRC = path.join(ROOT_DIR, 'slots.json');

export const MAX_AGENTS = 12;

export const DEFAULT_TEMPLATES = [
  {
    id: 'tpl_penulis',
    nama: 'Tim Penulis Naskah',
    deskripsi: 'Alur riset hingga penulisan naskah final (ASUMSI).',
    color: '#3b82f6',
    roles: ['Periset Konten', 'Ahli Strategi Konten', 'Pencerita Psikologis', 'Penulis Naskah Final'],
    subfolders: ['01_riset', '02_strategi', '03_cerita', '04_naskah'],
    builtin: true,
  },
  {
    id: 'tpl_produksi',
    nama: 'Tim Produksi Video',
    deskripsi: 'Alur produksi suara/VO, video, hingga unggah (ASUMSI).',
    color: '#10b981',
    roles: ['Produksi Suara/VO', 'Produksi Video', 'Pengunggah'],
    subfolders: ['05_suara', '06_video', '07_unggah'],
    builtin: true,
  },
];

function loadBaseSlots() {
  if (!fs.existsSync(SLOTS_SRC)) return [];
  return JSON.parse(fs.readFileSync(SLOTS_SRC, 'utf-8'));
}

function initStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(STORE_PATH)) {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
  }

  const baseSlots = loadBaseSlots();
  const agents = [];
  for (const s of baseSlots) {
    if (s.status === 'aktif') {
      const name = s.nama.replace('Slot_', '');
      agents.push({
        id: `agent_${name.toLowerCase()}`,
        nama: name,
        peran: name === 'Leader' ? 'Pemimpin Tim' : name === 'SPV' ? 'Supervisor' : 'Agent AI',
        timId: null,
        slotNama: s.nama,
        status: 'menganggur',
        tugasAktif: null,
        progress: null,
        appearance: {
          shirtColor: '#64748b',
          hairStyle: name === 'Riska' || name === 'Tiara' ? 'hijab' : name === 'SPV' || name === 'Lipo' ? 'peci' : 'short',
          hairColor: '#3b2f2f',
          skinColor: '#f2cbb0',
          gender: 'netral',
        },
        skills: [],
        comboOverride: null,
      });
    }
  }

  const initial = { agents, teams: [], templates: DEFAULT_TEMPLATES, projects: [], logs: [] };
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  return initial;
}

export function readStore() {
  return initStore();
}

export function writeStore(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

export function getSlotsWithStatus() {
  const baseSlots = loadBaseSlots();
  const store = readStore();
  const occupied = new Map(store.agents.map((a) => [a.slotNama, a]));
  return baseSlots.map((s) => {
    const occupant = occupied.get(s.nama);
    return {
      ...s,
      occupiedBy: occupant ? occupant.id : null,
      status: occupant ? 'aktif' : 'kosong',
    };
  });
}

export function pickNextFreeSlot(preferredSlotNama = null) {
  const slots = getSlotsWithStatus();
  if (preferredSlotNama) {
    const found = slots.find((s) => s.nama === preferredSlotNama && !s.occupiedBy);
    if (found) return found;
  }
  const priority = (s) => {
    if (s.lantai_area === 'Lantai2' && !s.nama.includes('Cadangan')) return 1;
    if (s.lantai_area === 'Lantai1' && !s.nama.includes('Cadangan')) return 2;
    if (s.nama.includes('Cadangan')) return 3;
    return 4;
  };
  const free = slots.filter((s) => !s.occupiedBy).sort((a, b) => priority(a) - priority(b));
  return free[0] || null;
}
