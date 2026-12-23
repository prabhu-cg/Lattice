/** The starter foundations a new project can begin with: global values, then semantic aliases. */
import { fromHex } from '../tokens/index.ts';
import type { Token, TokenCollection, TokenValue } from '../specification/index.ts';

export const foundationCategories = ['color', 'typography', 'spacing', 'radius', 'border', 'elevation', 'breakpoint', 'motion'] as const;
export type StarterCategory = (typeof foundationCategories)[number];

export const categoryNames: Record<TokenCollection['category'], string> = { color: 'Colour', typography: 'Typography', spacing: 'Spacing and sizing', radius: 'Radius', border: 'Border', elevation: 'Elevation', breakpoint: 'Breakpoints', motion: 'Motion', mixed: 'Mixed' };

export const tokenId = (path: string) => `tok_${path.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

type Row = [path: string, type: Token['type'], tier: NonNullable<Token['tier']>, value: TokenValue | string, dark?: TokenValue | string];

const px = (value: number) => ({ value, unit: 'px' as const });
const color = (hex: string) => fromHex(hex)!;
const ref = (path: string) => ({ ref: tokenId(path) });

const palette: [string, string][] = [
  ['white', '#ffffff'], ['gray-50', '#f7f7f8'], ['gray-100', '#ececef'], ['gray-300', '#c4c5cc'], ['gray-500', '#777986'], ['gray-600', '#5b5d6b'], ['gray-800', '#2b2d38'], ['gray-900', '#1a1b22'], ['gray-950', '#111217'],
  ['indigo-300', '#a9b4ff'], ['indigo-400', '#8b98f8'], ['indigo-600', '#4152d9'], ['indigo-700', '#3341b8'], ['indigo-50', '#eef0ff'],
  ['red-300', '#ff9d94'], ['red-700', '#b3261e'], ['red-50', '#fdecea'], ['red-900', '#43201d'],
  ['green-300', '#7fd6a2'], ['green-700', '#1d6b42'], ['green-50', '#e6f5ec'], ['green-900', '#163626'],
  ['amber-300', '#f4c95f'], ['amber-800', '#7a5200'], ['amber-50', '#fdf3dc'], ['amber-900', '#3d2f0e'],
];

const semantic = (path: string, light: string, dark: string): Row => [path, 'color', 'semantic', ref(`color.palette.${light}`), ref(`color.palette.${dark}`)];

const rows: Record<StarterCategory, Row[]> = {
  color: [
    ...palette.map(([name, hex]): Row => [`color.palette.${name}`, 'color', 'global', color(hex)]),
    semantic('color.surface.default', 'white', 'gray-900'),
    semantic('color.surface.raised', 'gray-50', 'gray-800'),
    semantic('color.surface.overlay', 'white', 'gray-800'),
    semantic('color.text.default', 'gray-900', 'gray-50'),
    semantic('color.text.muted', 'gray-600', 'gray-300'),
    semantic('color.text.accent', 'indigo-700', 'indigo-300'),
    semantic('color.border.subtle', 'gray-100', 'gray-800'),
    semantic('color.border.control', 'gray-500', 'gray-500'),
    semantic('color.action.primary', 'indigo-600', 'indigo-400'),
    semantic('color.action.primary-hover', 'indigo-700', 'indigo-300'),
    semantic('color.action.on-primary', 'white', 'gray-950'),
    semantic('color.focus.ring', 'indigo-600', 'indigo-300'),
    semantic('color.feedback.danger', 'red-700', 'red-300'),
    semantic('color.feedback.danger-surface', 'red-50', 'red-900'),
    semantic('color.feedback.success', 'green-700', 'green-300'),
    semantic('color.feedback.success-surface', 'green-50', 'green-900'),
    semantic('color.feedback.warning', 'amber-800', 'amber-300'),
    semantic('color.feedback.warning-surface', 'amber-50', 'amber-900'),
    semantic('color.feedback.info-surface', 'indigo-50', 'gray-800'),
  ],
  typography: [
    ['font.family.sans', 'fontFamily', 'global', ['system-ui', 'Segoe UI', 'Arial', 'sans-serif']],
    ['font.family.mono', 'fontFamily', 'global', ['ui-monospace', 'Menlo', 'monospace']],
    ['font.weight.regular', 'fontWeight', 'global', 400],
    ['font.weight.strong', 'fontWeight', 'global', 600],
    ['font.size.sm', 'dimension', 'global', px(12)],
    ['font.size.body', 'dimension', 'global', px(14)],
    ['font.size.title', 'dimension', 'global', px(18)],
    ['font.line.body', 'number', 'global', 1.5],
    ['font.style.body', 'typography', 'global', { fontFamily: ['system-ui', 'Arial', 'sans-serif'], fontSize: px(14), fontWeight: 400, letterSpacing: px(0), lineHeight: 1.5 }],
  ],
  spacing: [
    ...[4, 8, 12, 16, 20, 24, 32].map((v, i): Row => [`space.${i + 1}`, 'dimension', 'global', px(v)]),
    ['size.control.sm', 'dimension', 'global', px(32)],
    ['size.control.md', 'dimension', 'global', px(40)],
    ['size.control.lg', 'dimension', 'global', px(48)],
    ['size.target.min', 'dimension', 'global', px(24)],
    ['size.check', 'dimension', 'global', px(20)],
    ['size.panel.sm', 'dimension', 'global', px(240)],
    ['size.panel.md', 'dimension', 'global', px(360)],
  ],
  radius: [
    ['radius.sm', 'dimension', 'global', px(4)],
    ['radius.md', 'dimension', 'global', px(8)],
    ['radius.lg', 'dimension', 'global', px(14)],
    ['radius.full', 'dimension', 'global', px(999)],
  ],
  border: [
    ['border.width.default', 'dimension', 'global', px(1)],
    ['border.width.focus', 'dimension', 'global', px(2)],
  ],
  elevation: [
    ['elevation.raised', 'shadow', 'global', { color: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.12, hex: '#000000' }, offsetX: px(0), offsetY: px(1), blur: px(3), spread: px(0) }],
    ['elevation.overlay', 'shadow', 'global', { color: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.24, hex: '#000000' }, offsetX: px(0), offsetY: px(12), blur: px(32), spread: px(0) }],
  ],
  breakpoint: [
    ['breakpoint.sm', 'dimension', 'global', px(640)],
    ['breakpoint.md', 'dimension', 'global', px(900)],
    ['breakpoint.lg', 'dimension', 'global', px(1200)],
  ],
  motion: [
    ['motion.duration.fast', 'duration', 'global', { value: 150, unit: 'ms' }],
    ['motion.easing.standard', 'cubicBezier', 'global', [0.2, 0, 0, 1]],
  ],
};

export const collectionId = (category: TokenCollection['category']) => `col_${category}`;

/** An empty collection for a category. Colour gets light and dark modes; the rest need one. */
export function emptyCollection(category: TokenCollection['category']): TokenCollection {
  const modes: TokenCollection['modes'] = category === 'color' ? [{ id: 'mod_light', name: 'light' }, { id: 'mod_dark', name: 'dark' }] : [{ id: `mod_${category}`, name: 'default' }];
  return { schemaVersion: '1.1.0', kind: 'TokenCollection', id: collectionId(category), name: categoryNames[category], version: '1.0.0', category, modes, defaultModeId: modes[0].id, tokens: [] };
}

function starterToken(category: StarterCategory, [path, type, tier, value, dark]: Row): Token {
  const isColor = category === 'color';
  const values = { [isColor ? 'mod_light' : `mod_${category}`]: value as TokenValue, ...(isColor && dark !== undefined && { mod_dark: dark as TokenValue }) };
  return { id: tokenId(path), path: path.split('.') as Token['path'], type, tier, since: '1.0.0', values: structuredClone(values) };
}

export function starterCollections(): TokenCollection[] {
  return foundationCategories.map((category) => ({ ...emptyCollection(category), tokens: rows[category].map((row) => starterToken(category, row)) }));
}

/** The starter token with this id, plus the category it belongs to. Used when a template needs a missing token. */
export function findStarterToken(id: string): { category: StarterCategory; token: Token } | undefined {
  for (const category of foundationCategories) {
    const row = rows[category].find(([path]) => tokenId(path) === id);
    if (row) return { category, token: starterToken(category, row) };
  }
  return undefined;
}
