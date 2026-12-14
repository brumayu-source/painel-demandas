import { useState } from 'react';
import { brDate, dateOf, todayStr, tsOf } from '../../lib/fiscalCalc.js';

// campo numérico que só grava quando a pessoa sai do campo (evita gravar a cada tecla)
export function NumInput({ value, onCommit, placeholder, disabled, className = '', ariaLabel }) {
  const shown = value === null || value === undefined || value === '' ? '' : Number(value).toFixed(2);
  return (
    <input
      key={String(shown)}
      className={`fx-in ${className}`}
      type="number"
      inputMode="decimal"
      step="0.01"
      defaultValue={shown}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      onBlur={(e) => {
        const raw = e.target.value;
        const next = raw === '' ? null : parseFloat(raw);
        if (next !== null && Number.isNaN(next)) return;
        const prev = value === '' || value === undefined ? null : value === null ? null : Number(value);
        if (next !== prev) onCommit(next);
      }}
    />
  );
}

// "etiqueta" de status com data: clique marca com a data de hoje; clicar de novo permite ajustar a data ou limpar
export function StatusChip({ label, value, kind = 'date', onChange, disabled, hint }) {
  const [editing, setEditing] = useState(false);
  const d = dateOf(value);
  const set = !!d;
  const emit = (dateStr) => onChange(dateStr ? (kind === 'ts' ? tsOf(dateStr) : dateStr) : null);

  function toggle() {
    if (disabled) return;
    if (!set) emit(todayStr());
    else setEditing((e) => !e);
  }

  return (
    <span className={`fx-chip${set ? ' on' : ''}${disabled ? ' off' : ''}`} title={disabled ? hint : undefined}>
      <button type="button" className="fx-chip-btn" onClick={toggle} disabled={disabled && !set} aria-pressed={set}>
        {set ? '✓ ' : ''}{label}{set ? ` · ${brDate(d)}` : ''}
      </button>
      {editing && !disabled && (
        <span className="fx-chip-edit">
          <input
            type="date"
            value={d}
            max="2100-12-31"
            onChange={(e) => { if (e.target.value) emit(e.target.value); }}
            aria-label={`Data: ${label}`}
          />
          <button type="button" onClick={() => { emit(null); setEditing(false); }}>limpar</button>
          <button type="button" onClick={() => setEditing(false)}>ok</button>
        </span>
      )}
    </span>
  );
}

export function Seg({ options, value, onChange, disabled }) {
  return (
    <div className="fx-seg" role="group">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={value === o.id ? 'on' : ''}
          disabled={disabled}
          onClick={() => value !== o.id && onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
