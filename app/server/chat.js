import { readStore, writeStore } from './store.js';
import { runComboWithFallback } from './providers.js';
import { saveProjectOutputFile } from './projects.js';
import { appendLog } from './logger.js';

export async function sendDirectChat(agentId, userMessage) {
  const store = readStore();
  const agent = store.agents.find((a) => a.id === agentId);
  if (!agent) throw new Error('Agent tidak ditemukan.');

  store.chats = store.chats || {};
  store.chats[agentId] = store.chats[agentId] || [];
  store.chats[agentId].push({ role: 'user', content: userMessage, ts: new Date().toISOString() });

  const activeSkills = (agent.skills || []).filter((s) => s.enabled);
  const sys = activeSkills.length
    ? `Kamu adalah ${agent.nama} (${agent.peran}). Ikuti skill:\n` + activeSkills.map((s) => s.instruksi).join('\n')
    : `Kamu adalah ${agent.nama} (${agent.peran}). Jawab ringkas dalam Bahasa Indonesia.`;

  const messages = [{ role: 'system', content: sys }, ...store.chats[agentId].slice(-10).map((m) => ({ role: m.role, content: m.content }))];
  const out = await runComboWithFallback(messages, agent.comboOverride);

  const fresh = readStore();
  fresh.chats = fresh.chats || {};
  fresh.chats[agentId] = fresh.chats[agentId] || [];
  fresh.chats[agentId].push({ role: 'assistant', content: out.text, modelUsed: `${out.providerName}/${out.model}`, ts: new Date().toISOString() });
  writeStore(fresh);

  return { reply: out.text, modelUsed: `${out.providerName}/${out.model}`, history: fresh.chats[agentId] };
}

export async function runMeetingTurn({ topic, participantIds, maxTurns = 8, history = [], leaderId = null }) {
  const store = readStore();
  if (!participantIds || participantIds.length === 0) throw new Error('Pilih minimal 1 peserta rapat.');
  if (history.length >= maxTurns) throw new Error(`Batas giliran rapat (${maxTurns}) telah tercapai.`);

  const turnIdx = history.length;
  const speakerId = participantIds[turnIdx % participantIds.length];
  const speaker = store.agents.find((a) => a.id === speakerId);
  if (!speaker) throw new Error('Peserta rapat tidak ditemukan.');

  const isModerator = leaderId && speaker.id === leaderId;
  const transcript = history.map((h) => `${h.speakerName}: ${h.content}`).join('\n');
  const prompt = [
    `Topik rapat: ${topic}`,
    isModerator ? 'Peran Anda: Moderator/Pemimpin rapat.' : `Peran Anda: ${speaker.peran}.`,
    transcript ? `Percakapan sebelumnya:\n${transcript}` : 'Anda memulai diskusi ini.',
    'Berikan tanggapan singkat, jelas, dan konstruktif (maks 3 kalimat).',
  ].join('\n\n');

  const out = await runComboWithFallback([{ role: 'user', content: prompt }], speaker.comboOverride);
  return {
    speakerId: speaker.id,
    speakerName: speaker.nama,
    slotNama: speaker.slotNama,
    isModerator,
    content: out.text,
    modelUsed: `${out.providerName}/${out.model}`,
    ts: new Date().toISOString(),
  };
}

export function saveMeetingMinutes({ projectId, topic, history }) {
  const store = readStore();
  const project = (store.projects || []).find((p) => p.id === projectId);
  if (!project) throw new Error('Proyek tujuan notulen tidak ditemukan.');

  const md = [
    `# Notulen Rapat: ${topic}`,
    `Tanggal: ${new Date().toISOString()}`,
    '',
    '## Transkrip Diskusi Nyata',
    ...history.map((h, i) => `${i + 1}. **${h.speakerName}**${h.isModerator ? ' (Moderator)' : ''} [${h.modelUsed}]: ${h.content}`),
  ].join('\n');

  const pathSaved = saveProjectOutputFile(project.folderPath, 'notulen', `notulen_${Date.now()}.md`, md, false);
  appendLog({ type: 'rapat_notulen', projectId, message: `Notulen disimpan ke ${pathSaved}` });
  return pathSaved;
}
