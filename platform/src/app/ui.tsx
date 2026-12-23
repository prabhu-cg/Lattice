import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export function Chip({ kind, children }: { kind: 'error' | 'warning' | 'pass' | 'neutral'; children: ReactNode }) {
  return <span className={`chip chip--${kind}`}>{children}</span>;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A scrollable table with a caption for screen readers. */
export function Table({ label, head, rows, aligned }: { label: string; head: string[]; rows: ReactNode[][]; aligned?: boolean }) {
  return (
    <div className={aligned ? 'table table--aligned' : 'table'} role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} data-label={head[j]}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="section"><h2>{title}</h2>{children}</section>;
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
        <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls="tabpanel" aria-selected={t.id === active} tabIndex={t.id === active ? 0 : -1} onClick={() => onSelect(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}
