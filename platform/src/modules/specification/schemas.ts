import bundle from '../../../schemas/1.1/bundle.schema.json' with { type: 'json' };
import common from '../../../schemas/1.1/common.schema.json' with { type: 'json' };
import component from '../../../schemas/1.1/component.schema.json' with { type: 'json' };
import designSystem from '../../../schemas/1.1/design-system.schema.json' with { type: 'json' };
import tokenCollection from '../../../schemas/1.1/token-collection.schema.json' with { type: 'json' };
import workspace from '../../../schemas/1.1/workspace.schema.json' with { type: 'json' };

export const schemas = { common, tokenCollection, component, designSystem, workspace, bundle };
