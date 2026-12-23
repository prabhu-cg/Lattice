import { FileUp, FolderOpen } from 'lucide-react';

export function Start({ onOpen, onExample, busy, dragging }: { onOpen: () => void; onExample: () => void; busy: boolean; dragging: boolean }) {
  return (
    <div className="start">
      <h1>Open a design-system project</h1>
      <p className="lead">Check its tokens and component specifications, browse them, and export the project.</p>
      <div className={`drop${dragging ? ' drop--over' : ''}`}>
        <FileUp size={28} aria-hidden="true" />
        <p>Drop a <code>.lattice.json</code> file here, or</p>
        <div className="drop__actions">
          <button type="button" className="btn btn--primary" onClick={onOpen} disabled={busy}><FolderOpen size={18} aria-hidden="true" />{busy ? 'Reading…' : 'Open file'}</button>
          <button type="button" className="btn btn--outline" onClick={onExample} disabled={busy}>Load the Acme example</button>
        </div>
      </div>
      <dl className="facts">
        <div><dt>Stays on your device</dt><dd>Files are read in this browser. Nothing is uploaded.</dd></div>
        <div><dt>Not saved yet</dt><dd>Reloading the page closes the project. Editing and saving are not built.</dd></div>
        <div><dt>No file of your own?</dt><dd>Load the example (Button, Input and Card), then export it to see the format.</dd></div>
      </dl>
    </div>
  );
}
