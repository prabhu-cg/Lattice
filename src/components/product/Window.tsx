import { Mark } from '../ui/Logo';

const modules = ['Foundations', 'Components', 'Specification', 'Validation', 'Documentation', 'Integrations'];

/** Consistent frame for every concept mockup of the planned Lattice interface. */
export function Window({ active, crumb, chip, children }: { active: string; crumb: string; chip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="window">
      <div className="window__bar">
        <div className="window__title">
          <Mark size={18} />
          Acme UI <span>/ {crumb}</span>
        </div>
        {chip}
      </div>
      <div className="window__body">
        <div className="window__side" aria-hidden="true">
          <ul>
            {modules.map((m) => (
              <li key={m} className={m === active ? 'on' : undefined}>{m}</li>
            ))}
          </ul>
        </div>
        <div className="window__main">{children}</div>
      </div>
    </div>
  );
}
