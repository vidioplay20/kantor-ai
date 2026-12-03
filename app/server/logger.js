import { readStore, writeStore } from './store.js';

const MAX_LOGS = 500; // ASUMSI: rotasi otomatis maksimal 500 entri log terbaru

export function redactSecrets(text) {
  if (!text) return '';
  return String(text)
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, 'sk-***REDACTED***')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, 'AIza***REDACTED***')
    .replace(/Bearer\s+[A-Za-z0-9._-]{10,}/gi, 'Bearer ***REDACTED***');
}

export function appendLog({ type, agentId = null, agentName = null, teamId = null, projectId = null, message }) {
  const store = readStore();
  store.logs = store.logs || [];
  const entry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    type,
    agentId,
    agentName,
    teamId,
    projectId,
    message: redactSecrets(message),
  };
  store.logs.unshift(entry);
  if (store.logs.length > MAX_LOGS) {
    store.logs = store.logs.slice(0, MAX_LOGS);
  }
  writeStore(store);
  return entry;
}

export function addNotification(store, { kind, title, message, agentId = null, slotNama = null }) {
  store.notifications = store.notifications || [];
  const notif = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    kind, // 'tugas_selesai' | 'tugas_gagal' | 'butuh_persetujuan' | 'batas_token'
    title,
    message: redactSecrets(message),
    agentId,
    slotNama,
    read: false,
  };
  store.notifications.unshift(notif);
  if (store.notifications.length > 100) store.notifications = store.notifications.slice(0, 100);
  return notif;
}
