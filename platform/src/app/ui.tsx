import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export function Chip({ kind, children }: { kind: 'error' | 'warning' | 'pass' | 'neutral'; children: ReactNode }) {
  return <span className={`chip chip--${kind}`}>{children}</span>;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A scrollable table with a caption for screen readers. */
export function Table({ label, head, rows }: { label: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="table" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} data-label={head[j]}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Tabs<T extends string>({ label, tabs, active, onSelect }: { label: string; tabs: { id: T; label: string }[]; active: T; onSelect: (id: T) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const key = (event: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active);
    const next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onSelect(tabs[next]!.id);
    list.current?.querySelectorAll('button')[next]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={list} onKeyDown={key}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={t.id === active} tabIndex={t.id === active ? 0 : -1} onClick={() => onSelect(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  /** Shown visually hidden, for fields inside a labelled row. */
  bare?: boolean;
}

function Field({ label, hint, bare, children }: FieldProps & { children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className={bare ? 'sr-only' : undefined}>{label}</label>
      {children(id, hint ? `${id}-hint` : undefined)}
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

/**
 * A text input that commits on blur or Enter, so half-typed values are never saved or rejected.
 * onCommit may return a message, which is shown and leaves the draft in place to fix.
 */
export function TextField({ value, onCommit, multiline, rows = 3, type = 'text', placeholder, ...field }: FieldProps & { value: string; onCommit: (value: string) => string | void | undefined; multiline?: boolean; rows?: number; type?: string; placeholder?: string }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string>();
  useEffect(() => { setDraft(value); setError(undefined); }, [value]);
  const commit = () => setError(draft === value ? undefined : onCommit(draft) || undefined);
  return (
    <Field {...field}>
      {(id, describedBy) => {
        const props = { id, value: draft, placeholder, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, onBlur: commit, onChange: (e: { target: { value: string } }) => setDraft(e.target.value) };
        return (
          <>
            {multiline ? <textarea rows={rows} {...props} /> : <input type={type} {...props} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setDraft(value); }} />}
            {error && <p className="bad hint" role="alert">{error}</p>}
          </>
        );
      }}
    </Field>
  );
}

export function SelectField({ value, options, onChange, ...field }: FieldProps & { value: string; options: [value: string, label: string][]; onChange: (value: string) => void }) {
  return (
    <Field {...field}>
      {(id, describedBy) => (
        <select id={id} value={value} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)}>
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      )}
    </Field>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

/** A native modal dialog: focus is trapped and restored by the browser. */
export function Dialog({ title: heading, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="dialog" aria-labelledby={id} onClose={onClose}>
      <header><h2 id={id}>{heading}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} aria-hidden="true" /></button></header>
      {children}
    </dialog>
  );
}

export function Confirm({ title: heading, body, action, onConfirm, onClose }: { title: string; body: ReactNode; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog title={heading} onClose={onClose}>
      <div>{body}</div>
      <div className="dialog__actions">
        <button type="button" className="btn btn--outline" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn--danger" onClick={() => { onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Dialog>
  );
}

export function IconButton({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</button>;
}
