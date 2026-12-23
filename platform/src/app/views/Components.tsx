import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { readComponent, readDocument, addComponent } from '../../modules/import/index.ts';
import type { Bundle, Component } from '../../modules/specification/index.ts';
import { addBlank, addFromTemplate, templates } from '../../modules/studio/index.ts';
import type { Apply } from '../store.ts';
import { Chip, Dialog, SelectField, plural } from '../ui.tsx';
import { componentCategories } from './categories.ts';

export function Components({ bundle, base, apply }: { bundle: Bundle; base: string; apply: Apply }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Component['category']>('actions');
  const [error, setError] = useState<string>();

  const open = (result: { bundle: Bundle; component: Component }) => {
    const message = apply(result.bundle);
    if (message) return setError(message);
    location.hash = `${base}/components/${result.component.id}`;
  };
  const blank = (event: FormEvent) => {
    event.preventDefault();
    open(addBlank(bundle, name, category));
  };
  const importComponent = async (file: File | undefined) => {
    if (!file) return;
    const read = await readDocument(await file.text(), file.name);
    const component = read.ok ? readComponent(read.value) : read;
    const added = component.ok ? addComponent(bundle, component.value) : component;
    if (!added.ok) return setError(`Could not import ${file.name}. ${added.error.message}`);
    const message = apply(added.value);
    setError(message);
    if (!message) setAdding(false);
  };

  return (
    <>
      <div className="page-head">
        <h1>Components</h1>
        <button type="button" className="btn btn--primary btn--sm" onClick={() => { setError(undefined); setAdding(true); }}><Plus size={16} aria-hidden="true" />Add component</button>
      </div>
      {bundle.components.length === 0 && <p className="empty-note">No components yet. Start from a template, which brings any tokens it needs, or create a blank one.</p>}
      {componentCategories.map(([id, label]) => {
        const items = bundle.components.filter((c) => c.category === id);
        if (!items.length) return null;
        return (
          <section key={id} className="group">
            <h2>{label}</h2>
            <ul className="projects">
              {items.map((c) => (
                <li key={c.id}>
                  <a href={`${base}/components/${c.id}`}><strong>{c.name}</strong><span className="muted">{c.description}</span></a>
                  <Chip kind="neutral">{c.status}</Chip>
                  <span className="muted projects__date">{plural(c.properties.length, 'property').replace('propertys', 'properties')}, v{c.version}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {adding && (
        <Dialog title="Add component" onClose={() => setAdding(false)}>
          {error && <p className="bad" role="alert">{error}</p>}
          <h3>From a template</h3>
          <div className="template-grid">
            {templates.map((t) => <button key={t.id} type="button" className="template" onClick={() => open(addFromTemplate(bundle, t.id))}><strong>{t.name}</strong><span className="muted">{t.description}</span></button>)}
          </div>
          <h3>Blank</h3>
          <form onSubmit={blank} className="inline inline--end">
            <label className="field">Name<input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="DatePicker" /></label>
            <SelectField label="Category" value={category} options={componentCategories} onChange={(v) => setCategory(v as Component['category'])} />
            <button type="submit" className="btn btn--outline">Create</button>
          </form>
          <h3>From a file</h3>
          <label className="field">A component exported from Lattice (JSON or YAML)<input type="file" accept=".json,.yaml,.yml" onChange={(e) => { void importComponent(e.target.files?.[0]); e.target.value = ''; }} /></label>
        </Dialog>
      )}
    </>
  );
}
