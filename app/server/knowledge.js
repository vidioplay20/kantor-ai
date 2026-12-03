import { readStore, writeStore } from './store.js';

const MAX_KB_BYTES = 2 * 1024 * 1024; // ASUMSI: 2 MB

export function addKnowledgeDoc({ ownerType, ownerId, fileName, content }) {
  const store = readStore();
  const cleanName = String(fileName || '').trim();
  const text = String(content || '');
  if (!cleanName || !/\.(txt|md)$/i.test(cleanName)) {
    throw new Error('Format file referensi wajib .txt atau .md.');
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_KB_BYTES) {
    throw new Error('Ukuran file referensi melebihi batas 2 MB.');
  }

  // Pecah berdasarkan paragraf / heading agar hemat token saat retrieval
  const rawChunks = text
    .split(/\n{2,}/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  const chunks = rawChunks.map((c, idx) => ({
    index: idx + 1,
    text: c.slice(0, 1200),
  }));

  const doc = {
    id: `kb_${Date.now()}`,
    ownerType, // 'agent' | 'team'
    ownerId,
    fileName: cleanName,
    chunks,
    createdAt: new Date().toISOString(),
  };

  store.knowledge = store.knowledge || [];
  store.knowledge.push(doc);
  writeStore(store);
  return { id: doc.id, fileName: doc.fileName, chunkCount: chunks.length };
}

export function retrieveRelevantChunks(query, agentId, teamId, topK = 3) {
  const store = readStore();
  const docs = (store.knowledge || []).filter(
    (d) => (d.ownerType === 'agent' && d.ownerId === agentId) || (teamId && d.ownerType === 'team' && d.ownerId === teamId)
  );
  if (docs.length === 0) return [];

  const terms = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scored = [];
  for (const doc of docs) {
    for (const ch of doc.chunks) {
      const lower = ch.text.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (lower.includes(t)) score += 1;
      }
      if (score > 0 || terms.length === 0) {
        scored.push({ fileName: doc.fileName, partIndex: ch.index, text: ch.text, score });
      }
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
