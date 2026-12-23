/** Assembles the example project from its separate documents. */
import type { Bundle } from '../../src/modules/specification/index.ts';
import button from './components/button.json' with { type: 'json' };
import card from './components/card.json' with { type: 'json' };
import input from './components/input.json' with { type: 'json' };
import designSystem from './design-system.json' with { type: 'json' };
import tokens from './tokens.json' with { type: 'json' };
import workspace from './workspace.json' with { type: 'json' };

export const acme = {
  schemaVersion: '1.2.0',
  kind: 'Bundle',
  workspace,
  designSystems: [designSystem],
  tokenCollections: [tokens],
  components: [button, input, card],
} as unknown as Bundle;
