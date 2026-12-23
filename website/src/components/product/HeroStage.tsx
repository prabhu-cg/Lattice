import { DocsScreen, IntegrationScreen, SpecScreen, TokensScreen, ValidationScreen } from './Screens';

const stages = [
  { id: 'tokens', label: 'Design tokens', short: 'Tokens', Screen: TokensScreen },
  { id: 'spec', label: 'Component specification', short: 'Spec', Screen: SpecScreen },
  { id: 'validation', label: 'Validation', short: 'Check', Screen: ValidationScreen },
  { id: 'docs', label: 'Documentation', short: 'Docs', Screen: DocsScreen },
  { id: 'integration', label: 'Developer and AI integration', short: 'Connect', Screen: IntegrationScreen },
];
const initial = 1;

export function HeroStage() {
  return (
    <div className="stage">
      <div className="wrap" data-tabs>
        <ol className="route" role="tablist" aria-label="Follow one component through Lattice">
          {stages.map((s, i) => (
            <li key={s.id} role="presentation">
              <button type="button" role="tab" id={`tab-${s.id}`} aria-controls={`panel-${s.id}`} aria-selected={i === initial} tabIndex={i === initial ? 0 : -1}>
                <span className="node" />
                <span className="long">{s.label}</span>
                <span className="short" aria-hidden="true">{s.short}</span>
              </button>
            </li>
          ))}
        </ol>
        {stages.map(({ id, Screen }, i) => (
          <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} className={i === initial ? 'is-active' : undefined}>
            <Screen />
          </div>
        ))}
        <p className="caption">Concept mockup of the planned Lattice interface, using example data. Not a released product.</p>
      </div>
    </div>
  );
}
