/** Single source of truth for delivery status. Change a status here and every page follows. */
export const statusLabels = {
  available: 'Available',
  building: 'In development',
  next: 'Up next',
  planned: 'Planned',
} as const;

export type Status = keyof typeof statusLabels;
export type ReleaseId = 'v1.0' | 'v1.1' | 'v1.5' | 'v2.0' | 'teams';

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
    status: 'available',
    items: [
      'Component registry in your browser',
      'Versioning and comparison between releases',
      'Packages and shareable specifications',
      'Documentation you can export and host anywhere',
      'GitHub pull requests with your own token (experimental)',
      'A server you host yourself, with read-only MCP (experimental)',
    ],
  },
  {
    id: 'v2.0',
    version: 'V2.0',
    title: 'Brands, Governance and AI Assist',
    summary: 'Run several brands, see the health of a system and get suggestions you approve.',
    status: 'available',
    items: [
      'Multiple brands sharing one set of components',
      'Health report: automated checks, kept apart from reviews by people',
      'Component usage scan and a check for your build pipeline',
      'Optional AI assist with your own key; nothing changes until you approve it (experimental)',
    ],
  },
  {
    id: 'teams',
    version: 'Later',
    title: 'Teams and Cloud',
    summary: 'Work on one system with other people.',
    status: 'planned',
    items: [
      'Accounts and shared projects',
      'Comments, review and approval',
      'Publishing permissions and audit log',
    ],
  },
];

export const releaseById = (id: ReleaseId): Release => releases.find((r) => r.id === id)!;
