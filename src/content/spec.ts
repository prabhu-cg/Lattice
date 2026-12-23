/** The one example component followed through the whole site. Illustrative, not a released schema. */
export const buttonSpec = {
  identity: { id: 'button', name: 'Button', version: '0.1.0', category: 'Actions', status: 'draft' },
  props: {
    variant: { type: 'enum', values: ['primary', 'secondary', 'ghost'], default: 'primary' },
    size: { type: 'enum', values: ['sm', 'md', 'lg'], default: 'md' },
    loading: { type: 'boolean', default: false },
    disabled: { type: 'boolean', default: false },
  },
  variants: {
    variant: ['primary', 'secondary', 'ghost'],
    states: ['default', 'hover', 'focus-visible', 'disabled', 'loading'],
  },
  anatomy: [
    { slot: 'leadingIcon', required: false },
    { slot: 'label', required: true },
    { slot: 'trailingIcon', required: false },
  ],
  events: { press: { payload: 'PressEvent', suppressedWhen: ['disabled', 'loading'] } },
  tokens: {
    background: '{color.action.primary}',
    text: '{color.action.on-primary}',
    radius: '{radius.control}',
    paddingInline: '{space.5}',
  },
  accessibility: { role: 'button', keyboard: ['Enter', 'Space'], minTargetSize: 24, minContrast: 4.5 },
  responsive: { 'max-width: 640px': { width: 'fill' } },
  usage: { do: 'Name the action: "Save changes".', dont: 'Use two primary buttons in one group.' },
  implementations: {
    react: { component: 'Button', import: '@acme/ui/button' },
    vue: { component: 'LButton', import: '@acme/ui-vue/button' },
  },
};

export const facets = [
  { id: 'identity', label: 'Identity', note: 'A stable id, a version and a status, so everything else has something to point at.' },
  { id: 'props', label: 'Properties', note: 'Every property has a type, allowed values and a default.' },
  { id: 'variants', label: 'Variants and states', note: 'Variants and interaction states are enumerated, so a missing one can be detected.' },
  { id: 'anatomy', label: 'Anatomy and slots', note: 'Named parts, and which of them are required.' },
  { id: 'events', label: 'Events', note: 'What the component emits, with what payload, and when it stays silent.' },
  { id: 'tokens', label: 'Token references', note: 'References to tokens, never copied values.' },
  { id: 'accessibility', label: 'Accessibility', note: 'Role, keyboard behaviour, target size and contrast, stated as requirements.' },
  { id: 'responsive', label: 'Responsive', note: 'How the component behaves as space changes.' },
  { id: 'usage', label: 'Usage', note: 'Guidance that travels with the definition.' },
  { id: 'implementations', label: 'Framework mappings', note: 'Where each framework implements this specification.' },
] as const;

export type FacetId = (typeof facets)[number]['id'];
