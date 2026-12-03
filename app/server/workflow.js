import { readStore, writeStore } from './store.js';
import { executeAgentTask } from './projects.js';
import { addNotification, appendLog } from './logger.js';

export function createWorkflow({ nama, projectId, steps = [], maxRetries = 2 }) {
  const store = readStore();
  if (!String(nama || '').trim()) throw new Error('Nama alur wajib diisi.');
  if (!projectId) throw new Error('Proyek wajib dipilih.');
  if (!Array.isArray(steps) || steps.length === 0) throw new Error('Minimal 1 langkah alur.');

  const wf = {
    id: `wf_${Date.now()}`,
    nama: String(nama).trim(),
    projectId,
    maxRetries: Number(maxRetries) || 2,
    currentIndex: 0,
    status: 'siap', // 'siap' | 'berjalan' | 'menunggu_persetujuan' | 'selesai' | 'gagal'
    lastOutput: '',
    error: null,
    steps: steps.map((s, idx) => ({
      stepNumber: idx + 1,
      agentId: s.agentId,
      title: s.title || `Langkah ${idx + 1}`,
      subfolder: s.subfolder || '01_riset',
      prompt: s.prompt || '',
      requireApproval: Boolean(s.requireApproval),
      status: 'menunggu',
      outputFile: null,
      outputPreview: '',
      retries: 0,
      error: null,
    })),
  };

  store.workflows = store.workflows || [];
  store.workflows.unshift(wf);
  writeStore(store);
  return wf;
}

export async function runWorkflowFromCurrent(wfId) {
  const store = readStore();
  const wf = (store.workflows || []).find((w) => w.id === wfId);
  if (!wf) throw new Error('Alur tidak ditemukan.');

  wf.status = 'berjalan';
  wf.error = null;
  writeStore(store);

  while (wf.currentIndex < wf.steps.length) {
    const fresh = readStore();
    const curWf = fresh.workflows.find((w) => w.id === wfId);
    const step = curWf.steps[curWf.currentIndex];
    const agent = fresh.agents.find((a) => a.id === step.agentId);

    if (agent) {
      agent.progress = `Langkah ${step.stepNumber}/${curWf.steps.length}`;
      writeStore(fresh);
    }

    const combinedPrompt = curWf.lastOutput
      ? `${step.prompt}\n\n[Masukan dari langkah sebelumnya]:\n${curWf.lastOutput}`
      : step.prompt;

    try {
      const taskOut = await executeAgentTask({
        agentId: step.agentId,
        projectId: curWf.projectId,
        subfolder: step.subfolder,
        title: `${curWf.nama} - ${step.title}`,
        prompt: combinedPrompt,
      });

      const after = readStore();
      const wRef = after.workflows.find((w) => w.id === wfId);
      const sRef = wRef.steps[wRef.currentIndex];
      const aRef = after.agents.find((a) => a.id === step.agentId);

      sRef.status = 'selesai';
      sRef.outputFile = taskOut.outputFile;
      // Baca isi file untuk diteruskan ke langkah N+1
      const fs = await import('fs');
      const txt = taskOut.outputFile && fs.existsSync(taskOut.outputFile) ? fs.readFileSync(taskOut.outputFile, 'utf-8') : '';
      sRef.outputPreview = txt.slice(0, 600);
      wRef.lastOutput = txt.slice(0, 4000);
      if (aRef) aRef.progress = `Langkah ${sRef.stepNumber}/${wRef.steps.length} (Selesai)`;

      if (sRef.requireApproval && wRef.currentIndex < wRef.steps.length - 1) {
        wRef.status = 'menunggu_persetujuan';
        addNotification(after, {
          kind: 'butuh_persetujuan',
          title: `Persetujuan Manual: ${wRef.nama}`,
          message: `Langkah ${sRef.stepNumber} selesai. Setujui untuk lanjut ke langkah berikutnya.`,
          agentId: step.agentId,
          slotNama: aRef?.slotNama || null,
        });
        writeStore(after);
        return wRef;
      }

      wRef.currentIndex += 1;
      if (wRef.currentIndex >= wRef.steps.length) wRef.status = 'selesai';
      writeStore(after);
      wf.currentIndex = wRef.currentIndex;
      if (wRef.status === 'selesai') return wRef;
    } catch (err) {
      const failStore = readStore();
      const wRef = failStore.workflows.find((w) => w.id === wfId);
      const sRef = wRef.steps[wRef.currentIndex];
      sRef.status = 'gagal';
      sRef.error = err.message;
      wRef.status = 'gagal';
      wRef.error = `Berhenti di Langkah ${sRef.stepNumber}: ${err.message}`;
      writeStore(failStore);
      appendLog({ type: 'alur_gagal', projectId: wRef.projectId, message: wRef.error });
      return wRef;
    }
  }
  return wf;
}
