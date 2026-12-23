/** One entry per source. Each turns files into the same draft. */
import type { Draft, InputFile, SourceId } from '../draft.ts';
import { readCss } from './css.ts';
import { readDtcg } from './dtcg.ts';
import { readFigma } from './figma.ts';
import { readLattice } from './lattice.ts';
import { readStorybook } from './storybook.ts';
import { readTypeScript } from './typescript.ts';

export interface Adapter {
  id: SourceId;
  label: string;
  accept: string;
  help: string;
  read(files: InputFile[], now: string): Draft;
}

export const adapters: Adapter[] = [
  { id: 'dtcg', label: 'DTCG tokens (JSON)', accept: '.json', help: 'One file, or one per theme with light or dark in the name.', read: readDtcg },
  { id: 'lattice', label: 'Lattice JSON', accept: '.json', help: 'A project, a token collection or a component exported from Lattice.', read: readLattice },
  { id: 'storybook', label: 'Storybook metadata', accept: '.json', help: 'manifests/components.json from a built Storybook (it has the properties), or index.json (names only).', read: readStorybook },
  { id: 'typescript', label: 'TypeScript definitions', accept: '.ts,.tsx', help: 'Files with interfaces or types named …Props. The code is read, never run.', read: readTypeScript },
  { id: 'css', label: 'CSS custom properties', accept: '.css', help: 'Variables under :root and theme selectors such as [data-theme="dark"].', read: readCss },
  { id: 'figma', label: 'Figma', accept: '.json', help: 'Saved responses of GET /v1/files/:key and GET /v1/files/:key/variables/local.', read: readFigma },
];
