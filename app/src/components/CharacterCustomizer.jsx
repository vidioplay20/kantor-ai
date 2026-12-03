import React, { useEffect, useState } from 'react';
import { Palette, Save } from 'lucide-react';

const SHIRT_PALETTE = ['#6b9ac4', '#3d5a80', '#7ca982', '#c87d87', '#9b89b3', '#d4a359', '#c96f5b', '#6d7f5e', '#4ea8ab', '#6c7a89', '#d98a76'];
const HAIR_PALETTE = ['#2a201b', '#4a372d', '#7b6352', '#dcd6cc', '#9ca3af', '#475569'];

export default function CharacterCustomizer({ agent, onPreviewChange, onSave }) {
  const [draft, setDraft] = useState(agent.appearance || {});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const app = agent.appearance || {};
    setDraft({
      shirtColor: app.shirtColor || '#6b9ac4',
      hairColor: app.hairColor || '#2a201b',
      skinColor: app.skinColor || '#f2cbb0',
      gender: app.gender || 'netral',
      hairStyle: app.hairStyle || 'short',
      hijab: Boolean(app.hijab || app.hairStyle === 'hijab'),
      peci: Boolean(app.peci || app.hairStyle === 'peci'),
    });
  }, [agent.id]);

  const updateDraft = (patch) => {
    const next = { ...draft, ...patch };
    // Aturan visual yang jelas: jilbab dan peci tidak dipakai bersamaan
    if (patch.hijab === true) next.peci = false;
    if (patch.peci === true) next.hijab = false;
    next.hairStyle = next.hijab ? 'hijab' : next.peci ? 'peci' : (next.hairStyle === 'hijab' || next.hairStyle === 'peci' ? 'short' : next.hairStyle);
    setDraft(next);
    onPreviewChange?.(agent.id, next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(agent.id, draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, marginBottom: 8 }}>
        <Palette size={14} /> Kustomisasi: {agent.nama}
      </div>

      {/* Warna Baju */}
      <div style={{ marginBottom: 7 }}>
        <div style={{ fontSize: 11, color: '#475569', marginBottom: 3 }}>Warna Baju:</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {SHIRT_PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => updateDraft({ shirtColor: c })}
              style={{
                width: 18,
                height: 18,
                borderRadius: 4,
                background: c,
                border: draft.shirtColor === c ? '2px solid #0f172a' : '1px solid #cbd5e1',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
      </div>

      {/* Gender */}
      <div style={{ marginBottom: 7 }}>
        <label style={{ fontSize: 11, color: '#475569', display: 'block', marginBottom: 2 }}>Gender (opsional):</label>
        <select
          value={draft.gender || 'netral'}
          onChange={(e) => updateDraft({ gender: e.target.value })}
          style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
        >
          <option value="netral">Netral</option>
          <option value="pria">Pria</option>
          <option value="wanita">Wanita</option>
        </select>
      </div>

      {/* Model Rambut */}
      <div style={{ marginBottom: 7 }}>
        <label style={{ fontSize: 11, color: '#475569', display: 'block', marginBottom: 2 }}>Model Rambut:</label>
        <select
          value={draft.hijab || draft.peci ? 'short' : (draft.hairStyle || 'short')}
          disabled={draft.hijab}
          onChange={(e) => updateDraft({ hairStyle: e.target.value, hijab: false })}
          style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
        >
          <option value="short">Pendek Rapi</option>
          <option value="side_part">Belah Samping</option>
          <option value="bob">Bob</option>
        </select>
      </div>

      {/* Jilbab & Peci (independen dari gender, saling eksklusif secara visual) */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 7, fontSize: 11 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
          <input type="checkbox" checked={Boolean(draft.hijab)} onChange={(e) => updateDraft({ hijab: e.target.checked })} />
          Jilbab
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
          <input type="checkbox" checked={Boolean(draft.peci)} onChange={(e) => updateDraft({ peci: e.target.checked })} />
          Peci
        </label>
      </div>

      {/* Warna Rambut / Jilbab */}
      <div style={{ marginBottom: 8 }}>
        <div style={{ fontSize: 11, color: '#475569', marginBottom: 3 }}>Warna Rambut / Jilbab:</div>
        <div style={{ display: 'flex', gap: 4 }}>
          {HAIR_PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => updateDraft({ hairColor: c })}
              style={{
                width: 18,
                height: 18,
                borderRadius: 4,
                background: c,
                border: draft.hairColor === c ? '2px solid #0f172a' : '1px solid #cbd5e1',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        style={{
          width: '100%',
          padding: '6px',
          borderRadius: 6,
          border: 'none',
          background: '#1d4ed8',
          color: '#fff',
          cursor: 'pointer',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
        }}
      >
        <Save size={12} /> {saving ? 'Menyimpan...' : 'Simpan Karakter'}
      </button>
    </div>
  );
}
