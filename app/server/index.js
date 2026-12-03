import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { MAX_AGENTS, getSlotsWithStatus, pickNextFreeSlot, readStore, writeStore } from './store.js';
import {
  callSingleProvider,
  deleteProvider,
  getProvidersPublic,
  readProvidersRaw,
  runComboWithFallback,
  saveCombo,
  upsertProvider,
  writeProvidersRaw,
} from './providers.js';
import { createProject, executeAgentTask, PROJECTS_ROOT } from './projects.js';
import { appendLog } from './logger.js';
import { addKnowledgeDoc } from './knowledge.js';
import { createWorkflow, runWorkflowFromCurrent } from './workflow.js';
import { runMeetingTurn, saveMeetingMinutes, sendDirectChat } from './chat.js';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Sajikan model .glb dan slots.json langsung dari folder kerja d:\KANTOR
app.use('/assets', express.static(ROOT_DIR));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'kantor-ai-local' });
});

app.get('/api/slots', (_req, res) => {
  res.json(getSlotsWithStatus());
});

app.get('/api/agents', (_req, res) => {
  const store = readStore();
  res.json({ agents: store.agents, maxAgents: MAX_AGENTS });
});

app.post('/api/agents', (req, res) => {
  const store = readStore();
  if (store.agents.length >= MAX_AGENTS) {
    return res.status(400).json({ error: `Batas maksimal ${MAX_AGENTS} agent aktif tercapai.` });
  }
  const { nama, peran, timId, slotNama, appearance } = req.body || {};
  const cleanName = String(nama || '').trim();
  if (!cleanName) {
    return res.status(400).json({ error: 'Nama agent wajib diisi.' });
  }
  const slot = pickNextFreeSlot(slotNama || null);
  if (!slot) {
    return res.status(400).json({ error: 'Tidak ada slot kursi yang tersedia.' });
  }

  const newAgent = {
    id: `agent_${Date.now()}`,
    nama: cleanName,
    peran: String(peran || 'Agent AI').trim(),
    timId: timId || null,
    slotNama: slot.nama,
    status: 'menganggur',
    tugasAktif: null,
    progress: null,
    appearance: appearance || {
      shirtColor: '#3b82f6',
      hairStyle: 'short',
      hairColor: '#2d2420',
      skinColor: '#f2cbb0',
      gender: 'netral',
    },
    skills: [],
    comboOverride: null,
  };

  store.agents.push(newAgent);
  writeStore(store);
  res.status(201).json(newAgent);
});

app.patch('/api/agents/:id', (req, res) => {
  const store = readStore();
  const agent = store.agents.find((a) => a.id === req.params.id);
  if (!agent) {
    return res.status(404).json({ error: 'Agent tidak ditemukan.' });
  }
  const { appearance, peran, nama } = req.body || {};
  if (nama !== undefined && String(nama).trim()) agent.nama = String(nama).trim();
  if (peran !== undefined) agent.peran = String(peran).trim();
  if (appearance && typeof appearance === 'object') {
    const nextApp = { ...agent.appearance, ...appearance, customized: true };
    // Aturan visual: jilbab dan peci tidak dapat dipakai bersamaan
    if (appearance.hijab === true) nextApp.peci = false;
    if (appearance.peci === true) nextApp.hijab = false;
    nextApp.hairStyle = nextApp.hijab ? 'hijab' : nextApp.peci ? 'peci' : (nextApp.hairStyle === 'hijab' || nextApp.hairStyle === 'peci' ? 'short' : nextApp.hairStyle);
    agent.appearance = nextApp;
  }
  writeStore(store);
  res.json(agent);
});

app.delete('/api/agents/:id', (req, res) => {
  const store = readStore();
  const idx = store.agents.findIndex((a) => a.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Agent tidak ditemukan.' });
  }
  const [removed] = store.agents.splice(idx, 1);
  writeStore(store);
  res.json({ deleted: removed, deleteWorkOutput: Boolean(req.query.deleteWork === 'true') });
});

// === Provider AI, Combo Fallback, Uji Koneksi, & Sign in with ChatGPT ===
app.get('/api/providers', (_req, res) => {
  res.json(getProvidersPublic());
});

app.post('/api/providers', (req, res) => {
  const { id, name, kind, baseUrl, apiKey, defaultModel, active } = req.body || {};
  if (!id) return res.status(400).json({ error: 'ID provider wajib diisi.' });
  res.json(upsertProvider({ id, name, kind, baseUrl, apiKey, defaultModel, active }));
});

app.delete('/api/providers/:id', (req, res) => {
  res.json(deleteProvider(req.params.id));
});

app.post('/api/providers/test', async (req, res) => {
  try {
    const { providerId, model } = req.body || {};
    const out = await callSingleProvider(providerId, model, [
      { role: 'user', content: 'Balas singkat: OK' },
    ]);
    res.json({ ok: true, providerName: out.providerName, model: out.model, reply: out.text.slice(0, 80) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/combo', (req, res) => {
  res.json(saveCombo(req.body?.combo || []));
});

app.post('/api/combo/test', async (_req, res) => {
  try {
    const out = await runComboWithFallback([{ role: 'user', content: 'Balas singkat: OK' }]);
    res.json({
      ok: true,
      providerName: out.providerName,
      model: out.model,
      fallbackUsed: out.fallbackUsed,
      attempts: out.attempts,
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/siwc/config', (req, res) => {
  const data = readProvidersRaw();
  const { clientId } = req.body || {};
  data.siwc = { ...data.siwc, clientId: String(clientId || '').trim() };
  writeProvidersRaw(data);
  res.json(getProvidersPublic());
});

// === Skill Agent (Fase 6) ===
const MAX_SKILL_BYTES = 2 * 1024 * 1024; // ASUMSI: 2 MB

app.post('/api/skills/format-ai', async (req, res) => {
  try {
    const { rawText } = req.body || {};
    const text = String(rawText || '').trim();
    if (!text) return res.status(400).json({ error: 'Teks instruksi kosong.' });
    const out = await runComboWithFallback([
      {
        role: 'system',
        content: 'Rapikan teks berikut menjadi JSON valid dengan key: nama, deskripsi, instruksi. Jangan sertakan kode atau markdown lain.',
      },
      { role: 'user', content: text.slice(0, 8000) },
    ]);
    res.json({ ok: true, formattedRaw: out.text, modelUsed: `${out.providerName}/${out.model}` });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/agents/:id/skills', (req, res) => {
  const store = readStore();
  const agent = store.agents.find((a) => a.id === req.params.id);
  if (!agent) return res.status(404).json({ error: 'Agent tidak ditemukan.' });

  const { nama, deskripsi, instruksi, enabled = true, source = 'manual' } = req.body || {};
  const cleanName = String(nama || '').trim();
  const cleanInst = String(instruksi || '');
  if (!cleanName || !cleanInst.trim()) {
    return res.status(400).json({ error: 'Nama dan instruksi skill wajib diisi.' });
  }
  if (Buffer.byteLength(cleanInst, 'utf8') > MAX_SKILL_BYTES) {
    return res.status(400).json({ error: 'Ukuran skill melebihi batas maksimal 2 MB.' });
  }

  const skill = {
    id: `skill_${Date.now()}`,
    nama: cleanName,
    deskripsi: String(deskripsi || '').trim(),
    instruksi: cleanInst,
    enabled: Boolean(enabled),
    source,
    createdAt: new Date().toISOString(),
  };
  agent.skills = agent.skills || [];
  agent.skills.push(skill);
  writeStore(store);
  res.status(201).json(skill);
});

app.patch('/api/agents/:id/skills/:skillId', (req, res) => {
  const store = readStore();
  const agent = store.agents.find((a) => a.id === req.params.id);
  if (!agent) return res.status(404).json({ error: 'Agent tidak ditemukan.' });
  const skill = (agent.skills || []).find((s) => s.id === req.params.skillId);
  if (!skill) return res.status(404).json({ error: 'Skill tidak ditemukan.' });

  const { nama, deskripsi, instruksi, enabled } = req.body || {};
  if (nama !== undefined) skill.nama = String(nama).trim();
  if (deskripsi !== undefined) skill.deskripsi = String(deskripsi).trim();
  if (instruksi !== undefined) {
    if (Buffer.byteLength(String(instruksi), 'utf8') > MAX_SKILL_BYTES) {
      return res.status(400).json({ error: 'Ukuran skill melebihi 2 MB.' });
    }
    skill.instruksi = String(instruksi);
  }
  if (enabled !== undefined) skill.enabled = Boolean(enabled);
  writeStore(store);
  res.json(skill);
});

app.delete('/api/agents/:id/skills/:skillId', (req, res) => {
  const store = readStore();
  const agent = store.agents.find((a) => a.id === req.params.id);
  if (!agent) return res.status(404).json({ error: 'Agent tidak ditemukan.' });
  agent.skills = (agent.skills || []).filter((s) => s.id !== req.params.skillId);
  writeStore(store);
  res.json({ ok: true });
});

app.post('/api/agents/:id/skills/:skillId/share-team', (req, res) => {
  const store = readStore();
  const agent = store.agents.find((a) => a.id === req.params.id);
  if (!agent) return res.status(404).json({ error: 'Agent tidak ditemukan.' });
  if (!agent.timId) return res.status(400).json({ error: 'Agent belum tergabung dalam tim.' });
  const skill = (agent.skills || []).find((s) => s.id === req.params.skillId);
  if (!skill) return res.status(404).json({ error: 'Skill tidak ditemukan.' });

  let count = 0;
  for (const member of store.agents) {
    if (member.id !== agent.id && member.timId === agent.timId) {
      member.skills = member.skills || [];
      if (!member.skills.some((s) => s.nama === skill.nama)) {
        member.skills.push({ ...skill, id: `skill_${Date.now()}_${count}`, source: `shared:${agent.nama}` });
        count++;
      }
    }
  }
  writeStore(store);
  res.json({ sharedTo: count });
});

// === Tim & Templat Tim (Fase 7) ===
app.get('/api/teams', (_req, res) => {
  const store = readStore();
  res.json({ teams: store.teams || [], templates: store.templates || [] });
});

app.post('/api/teams', (req, res) => {
  const store = readStore();
  const { nama, deskripsi, color = '#3b82f6', leaderId = null, memberIds = [], subfolders = [] } = req.body || {};
  const cleanName = String(nama || '').trim();
  if (!cleanName) return res.status(400).json({ error: 'Nama tim wajib diisi.' });

  const team = {
    id: `team_${Date.now()}`,
    nama: cleanName,
    deskripsi: String(deskripsi || '').trim(),
    color,
    leaderId,
    subfolders,
  };
  store.teams = store.teams || [];
  store.teams.push(team);

  // Satu agent satu tim
  const idSet = new Set(memberIds);
  if (leaderId) idSet.add(leaderId);
  for (const a of store.agents) {
    if (idSet.has(a.id)) a.timId = team.id;
  }
  writeStore(store);
  res.status(201).json(team);
});

app.patch('/api/teams/:id', (req, res) => {
  const store = readStore();
  const team = (store.teams || []).find((t) => t.id === req.params.id);
  if (!team) return res.status(404).json({ error: 'Tim tidak ditemukan.' });

  const { nama, deskripsi, color, leaderId, memberIds } = req.body || {};
  if (nama !== undefined) team.nama = String(nama).trim();
  if (deskripsi !== undefined) team.deskripsi = String(deskripsi).trim();
  if (color !== undefined) team.color = color;
  if (leaderId !== undefined) team.leaderId = leaderId;

  if (Array.isArray(memberIds)) {
    const idSet = new Set(memberIds);
    if (team.leaderId) idSet.add(team.leaderId);
    for (const a of store.agents) {
      if (a.timId === team.id && !idSet.has(a.id)) a.timId = null;
      if (idSet.has(a.id)) a.timId = team.id;
    }
  }
  writeStore(store);
  res.json(team);
});

app.delete('/api/teams/:id', (req, res) => {
  const store = readStore();
  store.teams = (store.teams || []).filter((t) => t.id !== req.params.id);
  for (const a of store.agents) {
    if (a.timId === req.params.id) a.timId = null;
  }
  writeStore(store);
  res.json({ ok: true });
});

app.post('/api/templates', (req, res) => {
  const store = readStore();
  const { nama, deskripsi, color = '#6366f1', roles = [], subfolders = [] } = req.body || {};
  if (!String(nama || '').trim()) return res.status(400).json({ error: 'Nama templat wajib diisi.' });
  const tpl = {
    id: `tpl_${Date.now()}`,
    nama: String(nama).trim(),
    deskripsi: String(deskripsi || '').trim(),
    color,
    roles: Array.isArray(roles) ? roles : [],
    subfolders: Array.isArray(subfolders) ? subfolders : [],
    builtin: false,
  };
  store.templates = store.templates || [];
  store.templates.push(tpl);
  writeStore(store);
  res.status(201).json(tpl);
});

app.post('/api/templates/:id/apply', (req, res) => {
  const store = readStore();
  const tpl = (store.templates || []).find((t) => t.id === req.params.id);
  if (!tpl) return res.status(404).json({ error: 'Templat tidak ditemukan.' });

  const selectedRoles = Array.isArray(req.body?.selectedRoles) && req.body.selectedRoles.length > 0
    ? req.body.selectedRoles
    : tpl.roles;

  const remaining = MAX_AGENTS - store.agents.length;
  if (selectedRoles.length > remaining) {
    return res.status(400).json({
      error: `Menerapkan ${selectedRoles.length} peran akan melebihi batas maksimal ${MAX_AGENTS} agent (sisa kapasitas: ${remaining}). Pilih maksimal ${remaining} peran.`,
      remaining,
    });
  }

  const team = {
    id: `team_${Date.now()}`,
    nama: req.body?.teamName ? String(req.body.teamName).trim() : tpl.nama,
    deskripsi: tpl.deskripsi,
    color: tpl.color,
    leaderId: null,
    subfolders: tpl.subfolders || [],
  };
  store.teams = store.teams || [];
  store.teams.push(team);

  const createdAgents = [];
  for (let i = 0; i < selectedRoles.length; i++) {
    const role = String(selectedRoles[i]).trim();
    const slot = pickNextFreeSlot();
    if (!slot) break;
    const ag = {
      id: `agent_${Date.now()}_${i}`,
      nama: role.split(' ')[0] + (i + 1),
      peran: role,
      timId: team.id,
      slotNama: slot.nama,
      status: 'menganggur',
      tugasAktif: null,
      progress: null,
      appearance: {
        shirtColor: tpl.color,
        hairStyle: 'short',
        hairColor: '#2d2420',
        skinColor: '#f2cbb0',
        gender: 'netral',
        customized: true,
      },
      skills: [],
      comboOverride: null,
    };
    store.agents.push(ag);
    createdAgents.push(ag);
    if (i === 0) team.leaderId = ag.id;
  }

  writeStore(store);
  res.status(201).json({ team, createdAgents });
});

// === Proyek & Tugas Agent (Fase 8) ===
app.get('/api/projects', (_req, res) => {
  const store = readStore();
  res.json({ projects: store.projects || [], tasks: store.tasks || [] });
});

app.post('/api/projects', (req, res) => {
  try {
    const project = createProject(req.body || {});
    res.status(201).json(project);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/tasks', async (req, res) => {
  try {
    const task = await executeAgentTask(req.body || {});
    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// === Log Aktivitas & Notifikasi (Fase 9) ===
app.get('/api/logs', (req, res) => {
  const store = readStore();
  let logs = store.logs || [];
  const { q, type, agentId } = req.query;
  if (type) logs = logs.filter((l) => l.type === type);
  if (agentId) logs = logs.filter((l) => l.agentId === agentId);
  if (q) {
    const needle = String(q).toLowerCase();
    logs = logs.filter((l) => (l.message || '').toLowerCase().includes(needle) || (l.agentName || '').toLowerCase().includes(needle));
  }
  res.json({ logs });
});

app.get('/api/notifications', (_req, res) => {
  const store = readStore();
  res.json({ notifications: store.notifications || [] });
});

app.post('/api/notifications/read-all', (_req, res) => {
  const store = readStore();
  for (const n of store.notifications || []) n.read = true;
  writeStore(store);
  res.json({ ok: true });
});

// === Meter Token & Batas (Fase 10) ===
app.get('/api/token-usage', (_req, res) => {
  const store = readStore();
  res.json({
    records: store.tokenUsage || [],
    tokenConfig: store.tokenConfig || { limits: { perAgent: 0, perProject: 0, global: 0, action: 'stop' }, pricesPer1k: {} },
  });
});

app.post('/api/token-config', (req, res) => {
  const store = readStore();
  store.tokenConfig = {
    limits: req.body?.limits || store.tokenConfig?.limits || { perAgent: 0, perProject: 0, global: 0, action: 'stop' },
    pricesPer1k: req.body?.pricesPer1k || store.tokenConfig?.pricesPer1k || {},
  };
  writeStore(store);
  appendLog({ type: 'perubahan_token_config', message: 'Pengaturan batas & harga token diperbarui.' });
  res.json(store.tokenConfig);
});

// === Basis Pengetahuan (Fase 11) ===
app.get('/api/knowledge', (_req, res) => {
  const store = readStore();
  res.json({ docs: (store.knowledge || []).map((d) => ({ id: d.id, ownerType: d.ownerType, ownerId: d.ownerId, fileName: d.fileName, chunkCount: d.chunks.length })) });
});

app.post('/api/knowledge', (req, res) => {
  try {
    res.status(201).json(addKnowledgeDoc(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/knowledge/:id', (req, res) => {
  const store = readStore();
  store.knowledge = (store.knowledge || []).filter((d) => d.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

// === Alur Antar-Agent / Handoff (Fase 12) ===
app.get('/api/workflows', (_req, res) => {
  const store = readStore();
  res.json({ workflows: store.workflows || [] });
});

app.post('/api/workflows', async (req, res) => {
  try {
    const wf = createWorkflow(req.body || {});
    const result = await runWorkflowFromCurrent(wf.id);
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workflows/:id/approve', async (req, res) => {
  try {
    const store = readStore();
    const wf = (store.workflows || []).find((w) => w.id === req.params.id);
    if (!wf) return res.status(404).json({ error: 'Alur tidak ditemukan.' });
    wf.currentIndex += 1;
    writeStore(store);
    res.json(await runWorkflowFromCurrent(wf.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workflows/:id/retry', async (req, res) => {
  try {
    const store = readStore();
    const wf = (store.workflows || []).find((w) => w.id === req.params.id);
    if (!wf) return res.status(404).json({ error: 'Alur tidak ditemukan.' });
    const step = wf.steps[wf.currentIndex];
    if (step.retries >= wf.maxRetries) {
      return res.status(400).json({ error: `Batas pengulangan (${wf.maxRetries}) telah tercapai.` });
    }
    step.retries += 1;
    writeStore(store);
    res.json(await runWorkflowFromCurrent(wf.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workflows/:id/skip', async (req, res) => {
  try {
    const store = readStore();
    const wf = (store.workflows || []).find((w) => w.id === req.params.id);
    if (!wf) return res.status(404).json({ error: 'Alur tidak ditemukan.' });
    wf.steps[wf.currentIndex].status = 'dilewati';
    wf.currentIndex += 1;
    writeStore(store);
    if (wf.currentIndex >= wf.steps.length) {
      wf.status = 'selesai';
      writeStore(store);
      return res.json(wf);
    }
    res.json(await runWorkflowFromCurrent(wf.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// === Chat Langsung & Ruang Rapat (Fase 13) ===
app.get('/api/chat/:agentId', (req, res) => {
  const store = readStore();
  res.json({ history: (store.chats || {})[req.params.agentId] || [] });
});

app.post('/api/chat/:agentId', async (req, res) => {
  try {
    res.json(await sendDirectChat(req.params.agentId, String(req.body?.message || '')));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/meetings/turn', async (req, res) => {
  try {
    res.json(await runMeetingTurn(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/meetings/minutes', (req, res) => {
  try {
    const filePath = saveMeetingMinutes(req.body || {});
    res.json({ ok: true, filePath });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// === Simpan Video Rekaman Tur 360 (Fase 14) ===
app.post('/api/recordings', (req, res) => {
  try {
    const { projectId, fileName, base64Data } = req.body || {};
    const store = readStore();
    const proj = (store.projects || []).find((p) => p.id === projectId);
    const dir = proj ? path.join(proj.folderPath, 'rekaman') : path.join(PROJECTS_ROOT, '_rekaman');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const safeName = String(fileName || `tur_360_${Date.now()}.webm`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const outPath = path.join(dir, safeName);
    fs.writeFileSync(outPath, Buffer.from(base64Data, 'base64'));
    res.json({ ok: true, filePath: outPath });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// === Ekspor & Impor Konfigurasi Tanpa API Key (Fase 15) ===
app.get('/api/config/export', (_req, res) => {
  const store = readStore();
  res.json({
    exportedAt: new Date().toISOString(),
    agents: store.agents,
    teams: store.teams,
    templates: store.templates,
  });
});

app.post('/api/config/import', (req, res) => {
  const store = readStore();
  const { agents, teams, templates } = req.body || {};
  if (Array.isArray(agents)) store.agents = agents.slice(0, MAX_AGENTS);
  if (Array.isArray(teams)) store.teams = teams;
  if (Array.isArray(templates)) store.templates = templates;
  writeStore(store);
  res.json({ ok: true });
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`Server lokal Kantor AI berjalan di http://localhost:${PORT}`);
});
