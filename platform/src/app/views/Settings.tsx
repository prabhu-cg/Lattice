import type { Bundle, DesignSystem } from '../../modules/specification/index.ts';
import type { Apply } from '../store.ts';
import { SelectField, TextField, title } from '../ui.tsx';

export function Settings({ bundle, apply }: { bundle: Bundle; apply: Apply }) {
  const system = bundle.designSystems[0];
  const workspace = (change: (w: Bundle['workspace']) => void) => {
    const next = structuredClone(bundle);
    change(next.workspace);
    return apply(next);
  };
  const design = (change: (s: DesignSystem) => void) => {
    const next = structuredClone(bundle);
    change(next.designSystems[0]!);
    return apply(next);
  };
  return (
    <div className="form">
      <div className="page-head"><h1>Project settings</h1></div>
      <TextField label="Project name" value={bundle.workspace.name} onCommit={(v) => (v.trim() ? workspace((w) => (w.name = v.trim())) : 'Enter a name.')} />
      <TextField label="Description" multiline value={bundle.workspace.description ?? ''} onCommit={(v) => workspace((w) => { if (v.trim()) w.description = v; else delete w.description; })} />
      {system && (
        <>
          <h2>Design system</h2>
          <TextField label="System name" value={system.name} onCommit={(v) => (v.trim() ? design((s) => (s.name = v.trim())) : 'Enter a name.')} />
          <TextField label="Version" value={system.version} onCommit={(v) => (/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v) ? design((s) => (s.version = v)) : 'Use three numbers, such as 1.2.0.')} />
          <SelectField label="Status" value={system.status} options={['draft', 'review', 'stable', 'deprecated'].map((s) => [s, title(s)])} onChange={(v) => design((s) => (s.status = v as DesignSystem['status']))} />
          <TextField label="CSS variable prefix" value={system.cssPrefix ?? ''} hint="Exported variables start with --prefix-" onCommit={(v) => (v && !/^[a-z][a-z0-9-]{0,19}$/.test(v) ? 'Lowercase letters, digits and hyphens, up to 20.' : design((s) => { if (v) s.cssPrefix = v; else delete s.cssPrefix; }))} />
        </>
      )}
    </div>
  );
}
