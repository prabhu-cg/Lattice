/** Checks the built site: links, anchors, ARIA references and per-page metadata. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = 'dist';
const base = (process.env.BASE_PATH || '/').replace(/\/$/, '');
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
// dist/app is the separately built app; it has its own tests.
const pages = walk(dist).filter((f) => f.endsWith('.html') && !relative(dist, f).startsWith('app/'));
const problems = [];
const titles = new Map();
const descriptions = new Map();

const resolve = (path) => {
  const local = join(dist, path.slice(base.length));
  return [local, `${local}.html`, join(local, 'index.html')].find((c) => existsSync(c) && statSync(c).isFile());
};

for (const file of pages) {
  const name = relative(dist, file);
  const html = readFileSync(file, 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const fail = (msg) => problems.push(`${name}: ${msg}`);

  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  const description = html.match(/name="description" content="([^"]*)"/)?.[1];
  if (!title) fail('missing title');
  else if (titles.has(title)) fail(`title repeats ${titles.get(title)}`);
  else titles.set(title, name);
  if (!description) fail('missing description');
  else if (descriptions.has(description)) fail(`description repeats ${descriptions.get(description)}`);
  else descriptions.set(description, name);
  if (name !== '404.html' && !html.includes('rel="canonical"')) fail('missing canonical');
  if (!html.includes('property="og:image"')) fail('missing og:image');
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) fail('needs exactly one h1');
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) fail(`duplicate id ${id}`);
  for (const [, refs] of html.matchAll(/aria-(?:controls|labelledby|describedby)="([^"]+)"/g))
    for (const ref of refs.split(' ')) if (!ids.includes(ref)) fail(`ARIA reference to missing id ${ref}`);

  for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"]*|#[^"]*)"/g)) {
    const [address, hash] = url.split('#');
    const path = address.split('?')[0];
    const target = path ? resolve(path) : file;
    if (!target) fail(`broken link ${url}`);
    else if (hash && !readFileSync(target, 'utf8').includes(`id="${hash}"`)) fail(`missing anchor ${url}`);
  }
}

for (const file of ['sitemap-index.xml', 'robots.txt', 'og.png', 'favicon.svg', 'site.webmanifest', '404.html'])
  if (!existsSync(join(dist, file))) problems.push(`missing ${file}`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${pages.length} pages checked: links, anchors, ARIA references and metadata are consistent.`);
