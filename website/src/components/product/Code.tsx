/** Tiny JSON highlighter for static, trusted example data. */
export function Json({ data, label }: { data: unknown; label: string }) {
  return <Code label={label} source={JSON.stringify(data, null, 2)} />;
}

export function Code({ source, label }: { source: string; label: string }) {
  const parts = source.split(/("(?:[^"\\]|\\.)*"\s*:|"(?:[^"\\]|\\.)*"|\b(?:true|false|null|\d+(?:\.\d+)?)\b)/g);
  return (
    <pre className="code" tabIndex={0} role="region" aria-label={label}>
      <code>
        {parts.map((part, i) => {
          if (i % 2 === 0) return part;
          const cls = part.endsWith(':') ? 'tk-key' : part.startsWith('"') ? 'tk-str' : 'tk-val';
          return <span key={i} className={cls}>{part}</span>;
        })}
      </code>
    </pre>
  );
}
