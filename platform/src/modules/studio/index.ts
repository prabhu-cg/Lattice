/** Component Studio: templates and edits to components. */
export { templates } from './templates.ts';
export { buildComponent, type Template } from './build.ts';
export { addFromTemplate, addBlank, duplicateComponent, removeComponent, usedBy, ensureTokens, timestamp } from './operations.ts';
export { slug, uniqueId, uniqueName, collectIds } from './ids.ts';
export { removePart, renameProperty, removeProperty, removeState, setAllowedValues, setPropertyType, renameSlot, removeSlot } from './edits.ts';
