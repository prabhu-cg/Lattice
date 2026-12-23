import type { ReleaseId } from './roadmap';

export const pillars = [
  { name: 'Create', text: 'Build a new design system from foundations and reusable components.' },
  { name: 'Import', text: 'Bring existing design-system assets and specifications into a unified environment.' },
  { name: 'Define', text: 'Create structured, machine-readable component specifications.' },
  { name: 'Validate', text: 'Check component definitions for completeness, consistency and compliance.' },
  { name: 'Document', text: 'Generate clear, structured documentation for designers and developers.' },
  { name: 'Connect', text: 'Make design-system knowledge accessible through integrations and AI-agent interfaces.' },
];

export type Glyph = 'generator' | 'tokens' | 'studio' | 'spec' | 'validation' | 'docs' | 'import' | 'distribution';

export const capabilities: { name: string; text: string; release: ReleaseId; glyph: Glyph }[] = [
  { name: 'Design System Generator', glyph: 'generator', release: 'v1.0', text: 'Start a system from foundations: colour, type, spacing, radius and motion.' },
  { name: 'Token Management', glyph: 'tokens', release: 'v1.0', text: 'Primitive, semantic and component tokens with references kept intact.' },
  { name: 'Component Studio', glyph: 'studio', release: 'v1.0', text: 'Define anatomy, props, variants and states, with a preview beside them.' },
  { name: 'Machine-Readable Specifications', glyph: 'spec', release: 'v1.0', text: 'One canonical, versionable definition for every component.' },
  { name: 'Component Validation', glyph: 'validation', release: 'v1.0', text: 'Deterministic rules that report what is missing and where.' },
  { name: 'Documentation Generator', glyph: 'docs', release: 'v1.0', text: 'Reference pages produced from the specification itself.' },
  { name: 'Import Engine', glyph: 'import', release: 'v1.1', text: 'Bring in DTCG, Storybook, TypeScript, CSS or Figma, and review before anything changes.' },
  { name: 'Integration and Distribution', glyph: 'distribution', release: 'v1.5', text: 'Registry, versioning, GitHub and hosted documentation.' },
];
