/** Single source of truth for delivery status. Change a status here and every page follows. */
export const statusLabels = {
  available: 'Available',
  building: 'In development',
  next: 'Up next',
  planned: 'Planned',
} as const;

export type Status = keyof typeof statusLabels;
export type ReleaseId = 'v1.0' | 'v1.1' | 'v1.5' | 'v2.0';

export interface Release {
  id: ReleaseId;
  version: string;
  title: string;
  summary: string;
  status: Status;
  items: string[];
}

export const releases: Release[] = [
  {
    id: 'v1.0',
    version: 'V1.0',
    title: 'Core Design System Platform',
    summary: 'Create a system, specify its components, validate and document them, and export.',
    status: 'available',
    items: [
      'New design-system creation',
      'Token and foundation management',
      'Component Studio',
      'Canonical component specification',
      'Deterministic validation',
      'Documentation generation',
      'JSON, JSON Schema, Markdown, DTCG and CSS exports',
      'Local-first persistence',
    ],
  },
  {
    id: 'v1.1',
    version: 'V1.1',
    title: 'Import and Integrations',
    summary: 'Bring existing systems in and connect Lattice to the tools around it.',
    status: 'available',
    items: [
      'Existing design-system imports, reviewed before they change anything',
      'DTCG and structured file imports',
      'Storybook and TypeScript integration',
      'Figma import from saved files, with an experimental live read',
      'React and Vue adapters',
      'Local MCP integration',
    ],
  },
  {
    id: 'v1.5',
    version: 'V1.5',
    title: 'Registry and Distribution',
    summary: 'Version components, publish them and share specifications.',
    status: 'planned',
    items: [
      'Component registry',
      'Versioning',
      'GitHub integration',
      'Hosted documentation',
      'Shareable specifications',
      'Hosted MCP integration',
    ],
  },
  {
    id: 'v2.0',
    version: 'V2.0',
    title: 'Collaboration and Enterprise',
    summary: 'Work as a team across brands, with governance.',
    status: 'planned',
    items: [
      'Cloud workspaces',
      'Team collaboration',
      'Multi-brand support',
      'Governance',
      'Optional AI-assisted workflows',
      'Enterprise integrations',
    ],
  },
];

export const releaseById = (id: ReleaseId): Release => releases.find((r) => r.id === id)!;
