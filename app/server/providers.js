import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { decryptSecret, encryptSecret, maskSecret } from './crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const PROVIDERS_PATH = path.join(DATA_DIR, 'providers.json');

export const POPULAR_PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini', kind: 'gemini', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta', needsKey: true },
  { id: 'groq', name: 'Groq', kind: 'openai', defaultBaseUrl: 'https://api.groq.com/openai/v1', needsKey: true },
  { id: 'lmstudio', name: 'LM Studio (Lokal)', kind: 'openai', defaultBaseUrl: 'http://localhost:1234/v1', needsKey: false },
  { id: 'ollama', name: 'Ollama (Lokal)', kind: 'openai', defaultBaseUrl: 'http://localhost:11434/v1', needsKey: false },
  { id: 'openai', name: 'OpenAI API', kind: 'openai', defaultBaseUrl: 'https://api.openai.com/v1', needsKey: true },
  { id: 'openrouter', name: 'OpenRouter', kind: 'openai', defaultBaseUrl: 'https://openrouter.ai/api/v1', needsKey: true },
];

function initProviders() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(PROVIDERS_PATH)) {
    return JSON.parse(fs.readFileSync(PROVIDERS_PATH, 'utf-8'));
  }
  const initial = {
    connected: {},
    combo: [], // [{ id, providerId, model, enabled }]
    siwc: { clientId: '', connected: false, accountLabel: '' },
  };
  fs.writeFileSync(PROVIDERS_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  return initial;
}

export function readProvidersRaw() {
  return initProviders();
}

export function writeProvidersRaw(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PROVIDERS_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

export function getProvidersPublic() {
  const data = readProvidersRaw();
  const connectedPublic = {};
  for (const [id, cfg] of Object.entries(data.connected)) {
    const plainKey = cfg.encryptedKey ? decryptSecret(cfg.encryptedKey) : '';
    connectedPublic[id] = {
      id,
      name: cfg.name,
      kind: cfg.kind,
      baseUrl: cfg.baseUrl,
      defaultModel: cfg.defaultModel || '',
      hasKey: Boolean(plainKey),
      maskedKey: maskSecret(plainKey),
      active: Boolean(cfg.active),
    };
  }
  return {
    popular: POPULAR_PROVIDERS,
    connected: connectedPublic,
    combo: data.combo || [],
    siwc: data.siwc || { clientId: '', connected: false, accountLabel: '' },
  };
}

export function upsertProvider({ id, name, kind, baseUrl, apiKey, defaultModel, active = true }) {
  const data = readProvidersRaw();
  const existing = data.connected[id] || {};
  const encryptedKey = apiKey !== undefined && apiKey !== '' ? encryptSecret(apiKey) : (existing.encryptedKey || '');
  data.connected[id] = {
    id,
    name: name || existing.name || id,
    kind: kind || existing.kind || 'openai',
    baseUrl: (baseUrl || existing.baseUrl || '').replace(/\/+$/, ''),
    defaultModel: defaultModel !== undefined ? defaultModel : (existing.defaultModel || ''),
    encryptedKey,
    active,
  };
  writeProvidersRaw(data);
  return getProvidersPublic();
}

export function deleteProvider(id) {
  const data = readProvidersRaw();
  delete data.connected[id];
  data.combo = (data.combo || []).filter((c) => c.providerId !== id);
  writeProvidersRaw(data);
  return getProvidersPublic();
}

export function saveCombo(combo) {
  const data = readProvidersRaw();
  data.combo = Array.isArray(combo) ? combo : [];
  writeProvidersRaw(data);
  return getProvidersPublic();
}

export async function callSingleProvider(providerId, model, messages) {
  const data = readProvidersRaw();
  const cfg = data.connected[providerId];
  if (!cfg) throw new Error(`Provider '${providerId}' belum terhubung.`);
  const apiKey = cfg.encryptedKey ? decryptSecret(cfg.encryptedKey) : '';
  const targetModel = (model || cfg.defaultModel || '').trim();
  if (!targetModel) throw new Error(`Nama model untuk '${cfg.name}' belum diisi.`);

  if (cfg.kind === 'gemini') {
    const url = `${cfg.baseUrl}/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents }),
    });
    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(json?.error?.message || `HTTP ${resp.status}`);
    }
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    const usageMeta = json?.usageMetadata;
    const usage = usageMeta
      ? {
          promptTokens: usageMeta.promptTokenCount ?? null,
          completionTokens: usageMeta.candidatesTokenCount ?? null,
          totalTokens: usageMeta.totalTokenCount ?? null,
        }
      : null;
    return { text, model: targetModel, providerId, providerName: cfg.name, usage };
  }

  // OpenAI-compatible (OpenAI, Groq, OpenRouter, Ollama, LM Studio, Custom)
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const resp = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model: targetModel, messages }),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json?.error?.message || `HTTP ${resp.status}`);
  }
  const text = json?.choices?.[0]?.message?.content || '';
  const u = json?.usage;
  const usage = u
    ? {
        promptTokens: u.prompt_tokens ?? null,
        completionTokens: u.completion_tokens ?? null,
        totalTokens: u.total_tokens ?? null,
      }
    : null;
  return { text, model: json?.model || targetModel, providerId, providerName: cfg.name, usage };
}

export async function runComboWithFallback(messages, comboOverride = null) {
  const data = readProvidersRaw();
  const list = (comboOverride && comboOverride.length ? comboOverride : data.combo || []).filter((c) => c.enabled !== false);
  if (list.length === 0) {
    throw new Error('Tidak ada baris aktif pada Combo Fallback Router.');
  }

  const attempts = [];
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    try {
      const res = await callSingleProvider(row.providerId, row.model, messages);
      return {
        ...res,
        fallbackUsed: i > 0,
        attempts: [...attempts, { providerId: row.providerId, model: row.model, ok: true }],
      };
    } catch (err) {
      attempts.push({ providerId: row.providerId, model: row.model, ok: false, error: err.message });
    }
  }
  const summary = attempts.map((a) => `${a.providerId}/${a.model}: ${a.error}`).join(' | ');
  throw new Error(`Semua model di Combo gagal: ${summary}`);
}
