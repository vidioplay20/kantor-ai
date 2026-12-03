import React, { useRef, useState } from 'react';
import { Video, Square } from 'lucide-react';

export default function TurRecorderButton({ onStartRecordTur, onStopRecordTur, hideUI, onToggleHideUI }) {
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const recorderRef = useRef(null);
  const timerRef = useRef(null);

  const startRecording = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas || typeof canvas.captureStream !== 'function') {
      setStatusMsg('Browser tidak mendukung rekam kanvas.');
      return;
    }

    const mimeType = MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

    const stream = canvas.captureStream(30);
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType });
    recorderRef.current = rec;

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tur_360_kantor.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      setRecording(false);
      setProgress(100);
      setStatusMsg(`Video tersimpan (${ext.toUpperCase()})`);
      onStopRecordTur?.();
    };

    setRecording(true);
    setProgress(0);
    setStatusMsg('');
    onStartRecordTur?.();
    rec.start(250);

    // Satu putaran penuh 2*PI pada kecepatan default 0.3 rad/s = ~20.9 detik (atau stop manual)
    const durationMs = Math.round(((2 * Math.PI) / 0.3) * 1000);
    const started = Date.now();
    timerRef.current = setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - started) / durationMs) * 100));
      setProgress(pct);
      if (pct >= 100) {
        clearInterval(timerRef.current);
        if (rec.state === 'recording') rec.stop();
      }
    }, 200);
  };

  const stopEarly = () => {
    clearInterval(timerRef.current);
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, color: '#475569' }}>
        <input type="checkbox" checked={hideUI} onChange={(e) => onToggleHideUI?.(e.target.checked)} />
        Sembunyikan label
      </label>
      <button
        onClick={recording ? stopEarly : startRecording}
        style={{
          padding: '5px 9px',
          borderRadius: 7,
          border: 'none',
          background: recording ? '#dc2626' : '#4f46e5',
          color: '#fff',
          cursor: 'pointer',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 11,
        }}
      >
        {recording ? <Square size={11} /> : <Video size={12} />}
        {recording ? `Rekam ${progress}%` : 'Rekam Tur 360'}
      </button>
      {statusMsg && <span style={{ fontSize: 10, color: '#0f766e', fontWeight: 600 }}>{statusMsg}</span>}
    </div>
  );
}
