/**
 * A documentation site as plain files. All text from a design system is escaped, scripts
 * come only from the site itself, and pages work without JavaScript apart from search.
 */
import { componentMarkdown, guidance } from '../documentation/index.ts';
import { cssVarName, css, fileStem, type ExportFile } from '../export/index.ts';
import { closure, type Registry, type Release } from '../registry/index.ts';
import type { Component } from '../specification/index.ts';
import { createTokenIndex, formatValue, resolveToken, tokenPath } from '../tokens/index.ts';
import { siteCss, siteJs } from './assets.ts';

export const themes = ['auto', 'light', 'dark'] as const;
export type Theme = (typeof themes)[number];

export interface SiteOptions {
  theme?: Theme;
  /** Releases to include. All of them by default. */
  versions?: string[];
}

export const escapeHtml = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const e = escapeHtml;

/** Version strings are validated as semver; this keeps them safe in a path as well. */
const folder = (version: string) => version.replace(/[^0-9A-Za-z.+-]/g, '-');
const slugs = (components: Component[]) => {
  const used = new Set<string>();
  return new Map(components.map((c) => {
    let slug = fileStem(c.name);
    while (used.has(slug)) slug += '-2';
    used.add(slug);
    return [c.id as string, slug];
  }));
};

const table = (head: string[], rows: string[][]) => (rows.length ? `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">None.</p>');
/** Escaped first, then backticked names become code. */
const inline = (text: string) => e(text).replace(/`([^`]+)`/g, '<code>$1</code>');
const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>` : '');

interface Context {
  registry: Registry;
  release: Release;
  /** The folder being written: a version, or "latest". */
  at: string;
  shown: Release[];
  options: SiteOptions;
  slugs: Map<string, string>;
}

function page(ctx: Context, path: string, title: string, body: string): ExportFile {
  const depth = path.split('/').length;
  const root = '../'.repeat(depth);
  const here = `${root}${ctx.at}/`;
  const file = path;
  const components = [...ctx.release.bundle.components].sort((a, b) => a.name.localeCompare(b.name));
  const current = (target: string) => (target === file ? ' aria-current="page"' : '');
  const versions = [...ctx.shown].reverse();
  const html = `<!doctype html>
<html lang="en"${ctx.options.theme && ctx.options.theme !== 'auto' ? ` data-theme="${ctx.options.theme}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
${ctx.registry.visibility === 'private' ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<title>${e(title)} · ${e(ctx.registry.name)}</title>
<link rel="stylesheet" href="${root}assets/site.css">
<link rel="stylesheet" href="${root}assets/tokens-${folder(ctx.release.version)}.css">
<script src="${root}assets/search-${folder(ctx.release.version)}.js" defer></script>
<script src="${root}assets/site.js" defer></script>
</head>
<body data-root="${here}">
<a class="skip" href="#main">Skip to content</a>
<header>
<a class="brand" href="${here}index.html">${e(ctx.registry.name)}</a>
<div class="search" hidden><label for="search">Search</label><input id="search" type="search" autocomplete="off"><ul id="results" hidden></ul></div>
<details class="versions"><summary>${ctx.at === 'latest' ? `Latest, ${e(ctx.release.version)}` : `Version ${e(ctx.release.version)}`}</summary><ul>
<li><a href="${root}latest/index.html">Latest</a></li>
${versions.map((r) => `<li><a href="${root}${folder(r.version)}/${versionPath(ctx, r, file)}">${e(r.version)}</a></li>`).join('\n')}
</ul></details>
</header>
<div class="shell">
<nav aria-label="Documentation"><ul>
<li><a href="${here}index.html"${current('index.html')}>Overview</a></li>
<li><a href="${here}tokens.html"${current('tokens.html')}>Tokens</a></li>
<li><a href="${here}changes.html"${current('changes.html')}>Changes</a></li>
</ul><h2>Components</h2><ul>
${components.map((c) => `<li><a href="${here}components/${ctx.slugs.get(c.id)}.html"${current(`components/${ctx.slugs.get(c.id)}.html`)}>${e(c.name)}</a></li>`).join('\n')}
</ul></nav>
<main id="main">
${body}
</main>
</div>
</body>
</html>
`;
  return { name: `${ctx.at}/${path}`, mediaType: 'text/html', contents: html };
}

/** The same page in another version, or its overview when that version has no such page. */
function versionPath(ctx: Context, other: Release, path: string) {
  const component = path.match(/^components\/(.+)\.html$/)?.[1];
  if (!component) return path;
  return [...slugs(other.bundle.components).values()].includes(component) ? path : 'index.html';
}

const deprecationBanner = (ctx: Context, component: Component) => {
  const notice = ctx.registry.deprecations.find((d) => d.componentId === component.id);
  if (!notice && component.status !== 'deprecated') return '';
  const replacement = notice?.replacementId && ctx.slugs.get(notice.replacementId);
  const name = ctx.release.bundle.components.find((c) => c.id === notice?.replacementId)?.name;
  return `<p class="banner"><strong>Deprecated.</strong> ${e(notice?.reason ?? '')}${replacement ? ` Use <a href="${replacement}.html">${e(name)}</a> instead.` : ''}</p>`;
};

function componentPage(ctx: Context, c: Component): ExportFile {
  const bundle = ctx.release.bundle;
  const doc = c.documentation;
  const derived = guidance(bundle, c);
  const resolved = closure(ctx.registry, ctx.release, c);
  const tokens = new Map(bundle.tokenCollections.flatMap((x) => x.tokens.map((t) => [t.id as string, tokenPath(t)] as const)));
  const body = `<h1>${e(c.name)}</h1>
<p class="meta">Version ${e(c.version)} · ${e(c.status)} · ${e(c.category.replace('-', ' '))}</p>
${deprecationBanner(ctx, c)}
<p class="lead">${e(c.description)}</p>
<p>${e(doc.summary)}</p>
${doc.whenToUse.length ? `<h2>When to use</h2>${list(doc.whenToUse)}` : ''}
${doc.whenNotToUse.length ? `<h2>When not to use</h2>${list(doc.whenNotToUse)}` : ''}
<h2>Usage</h2>${list(derived.usage) || '<p class="muted">None.</p>'}
<h2>Anatomy</h2>${table(['Part', 'Required', 'Description'], c.anatomy.map((p) => [e(p.name), p.required ? 'Yes' : 'No', e(p.description)]))}
<h2>Properties</h2>${table(['Name', 'Type', 'Required', 'Default', 'Description'], c.properties.map((p) => [`<code>${e(p.name)}</code>`, e(p.type === 'enum' ? p.allowedValues.map((v) => v.value).join(' | ') : p.type), p.required ? 'Yes' : 'No', p.default === undefined ? '' : `<code>${e(JSON.stringify(p.default))}</code>`, `${e(p.description)}${p.deprecated ? ` <strong>Deprecated:</strong> ${e(p.deprecated.reason)}` : ''}`]))}
<h2>Slots</h2>${table(['Name', 'Accepts', 'Description'], c.slots.map((s) => [`<code>${e(s.name)}</code>`, e(s.accepts.join(', ')), e(s.description)]))}
<h2>Events</h2>${table(['Name', 'Payload', 'Description'], c.events.map((v) => [`<code>${e(v.name)}</code>`, e(v.payload.map((f) => `${f.name}: ${f.type}`).join(', ')), e(v.description)]))}
<h2>Accessibility</h2><p>Role: <code>${e(c.accessibility.role)}</code>. Name: ${e(c.accessibility.nameSource)} Focus: ${e(c.accessibility.focus)}</p>
${table(['Keys', 'Action'], c.accessibility.keyboard.map((k) => [e(k.keys.join(', ')), e(k.action)]))}
${list(c.accessibility.requirements.map((r) => `${r.criterion}: ${r.description}`))}
<h2>Do</h2>${list([...doc.do, ...derived.do]) || '<p class="muted">None.</p>'}
<h2>Don't</h2>${list([...doc.dont, ...derived.dont]) || '<p class="muted">None.</p>'}
<h2>Depends on</h2>${resolved.dependencies.length ? `<ul>${resolved.dependencies.map((d) => `<li><a href="${ctx.slugs.get(d.id)}.html">${e(d.name)}</a> ${e(d.version)}</li>`).join('')}</ul>` : '<p class="muted">No other components.</p>'}
<h2>Tokens</h2>${table(['Token'], resolved.tokenIds.map((id) => [`<a href="../tokens.html#${e(id)}"><code>${e(tokens.get(id))}</code></a>`]))}
${doc.supplementary?.trim() ? `<h2>Notes</h2><pre>${e(doc.supplementary.trim())}</pre>` : ''}`;
  return page(ctx, `components/${ctx.slugs.get(c.id)}.html`, c.name, body);
}

function tokensPage(ctx: Context): ExportFile {
  const { bundle } = ctx.release;
  const index = createTokenIndex(bundle.tokenCollections);
  const prefix = bundle.designSystems[0]?.cssPrefix;
  const sections = bundle.tokenCollections
    .filter((c) => c.tokens.length)
    .map((c) => {
      const rows = c.tokens.map((t) => [
        `<span id="${e(t.id)}"><code>${e(tokenPath(t))}</code></span>${t.deprecated ? ` <strong>Deprecated:</strong> ${e(t.deprecated.reason)}` : ''}`,
        `<code>${e(cssVarName(prefix, t.path))}</code>`,
        ...c.modes.map((m) => {
          const value = resolveToken(index, t.id, m.name);
          const swatch = t.type === 'color' ? `<span class="swatch sw-${e(t.id)}-${e(fileStem(m.name))}" aria-hidden="true"></span>` : '';
          return `${swatch}${e(value.ok ? formatValue(value.value.value) : 'unresolved')}`;
        }),
      ]);
      return `<h2>${e(c.category.charAt(0).toUpperCase() + c.category.slice(1))}</h2>${table(['Token', 'CSS variable', ...c.modes.map((m) => (c.modes.length > 1 ? m.name : 'Value'))], rows)}`;
    });
  return page(ctx, 'tokens.html', 'Tokens', `<h1>Tokens</h1>\n${sections.join('\n')}`);
}

/** Colour swatches as classes, because the pages allow no inline styles. */
function swatches(release: Release): string {
  const index = createTokenIndex(release.bundle.tokenCollections);
  const result = css(release.bundle);
  const rules = release.bundle.tokenCollections.flatMap((c) =>
    c.tokens.filter((t) => t.type === 'color').flatMap((t) =>
      c.modes.flatMap((m) => {
        const value = resolveToken(index, t.id, m.name);
        const text = value.ok ? formatValue(value.value.value) : '';
        // Only colour syntax reaches the stylesheet.
        return /^(#[0-9a-f]{3,8}|[a-z]+\([0-9a-z%.,/ -]+\))$/i.test(text) ? [`.sw-${t.id}-${fileStem(m.name)} { background: ${text}; }`] : [];
      }),
    ),
  );
  return `${result.ok ? '' : '/* Token variables could not be generated. */\n'}${rules.join('\n')}\n`;
}

function releasePages(ctx: Context): ExportFile[] {
  const { release, registry } = ctx;
  const system = release.bundle.designSystems[0];
  const components = [...release.bundle.components].sort((a, b) => a.name.localeCompare(b.name));
  const overview = `<h1>${e(system?.name ?? registry.name)}</h1>
<p class="lead">${e(registry.description || system?.description)}</p>
<p class="meta">Release ${e(release.version)}, published ${e(release.publishedAt.slice(0, 10))}</p>
${release.notes ? `<p>${e(release.notes)}</p>` : ''}
<h2>Components</h2>${table(['Component', 'Version', 'Status', 'Description'], components.map((c) => [`<a href="components/${ctx.slugs.get(c.id)}.html">${e(c.name)}</a>`, e(c.version), e(registry.deprecations.some((d) => d.componentId === c.id) ? 'deprecated' : c.status), e(c.description)]))}`;
  const changes = `<h1>Changes in ${e(release.version)}</h1>
${release.migrationNotes ? `<h2>Migration notes</h2><pre>${e(release.migrationNotes)}</pre>` : ''}
${(['major', 'minor', 'patch'] as const).map((level) => {
    const items = release.changes.filter((c) => c.level === level);
    return items.length ? `<h2>${{ major: 'Breaking changes', minor: 'Additions and changes', patch: 'Fixes' }[level]}</h2><ul>${items.map((c) => `<li><strong>${e(c.name)}</strong>: ${e(c.details.join(' '))}</li>`).join('')}</ul>` : '';
  }).join('')}`;
  return [page(ctx, 'index.html', 'Overview', overview), tokensPage(ctx), page(ctx, 'changes.html', 'Changes', changes), ...components.map((c) => componentPage(ctx, c))];
}

function searchIndex(release: Release): string {
  const names = slugs(release.bundle.components);
  const entries = [
    ...release.bundle.components.map((c) => ({ t: c.name, u: `components/${names.get(c.id)}.html`, k: 'Component', w: `${c.name} ${c.description} ${c.category} ${c.properties.map((p) => p.name).join(' ')}`.toLowerCase() })),
    ...release.bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => ({ t: tokenPath(t), u: `tokens.html#${t.id}`, k: 'Token', w: `${tokenPath(t)} ${t.description ?? ''}`.toLowerCase() }))),
  ];
  return `window.LATTICE_SEARCH = ${JSON.stringify(entries).replace(/</g, '\\u003c')};\n`;
}

export function buildSite(registry: Registry, options: SiteOptions = {}): ExportFile[] {
  const shown = registry.releases.filter((r) => !options.versions || options.versions.includes(r.version));
  const newest = shown.at(-1);
  if (!newest) return [];
  const text = (name: string, mediaType: string, contents: string): ExportFile => ({ name, mediaType, contents });
  const files: ExportFile[] = [
    text('index.html', 'text/html', `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=latest/index.html">${registry.visibility === 'private' ? '<meta name="robots" content="noindex, nofollow">' : ''}<title>${e(registry.name)}</title></head><body><a href="latest/index.html">Documentation</a></body></html>\n`),
    text('assets/site.css', 'text/css', siteCss),
    text('assets/site.js', 'text/javascript', siteJs),
  ];
  for (const release of shown) {
    files.push(text(`assets/tokens-${folder(release.version)}.css`, 'text/css', swatches(release)), text(`assets/search-${folder(release.version)}.js`, 'text/javascript', searchIndex(release)));
    for (const at of release === newest ? [folder(release.version), 'latest'] : [folder(release.version)]) {
      const ctx: Context = { registry, release, at, shown, options, slugs: slugs(release.bundle.components) };
      files.push(...releasePages(ctx), ...release.bundle.components.map((c) => text(`${at}/markdown/${ctx.slugs.get(c.id)}.md`, 'text/markdown', componentMarkdown(release.bundle, c))));
    }
  }
  if (registry.visibility === 'private') files.push(text('PRIVATE.txt', 'text/plain', 'This registry is private. These are plain files with no access control: anyone who can reach them can read them.\nHost them behind authentication, or serve them with the Lattice server, which requires a token.\n'));
  return files;
}
