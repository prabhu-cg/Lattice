/** Regenerates raster icons and the social card. Needs Google Chrome for the card (set CHROME to override). */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const mark = readFileSync('public/favicon.svg', 'utf8').replace(/<style>.*<\/style>/, '<style>.ink{fill:#292929}</style>');

async function icon(file, size, inset) {
  const inner = await sharp(Buffer.from(mark), { density: 1200 }).resize(Math.round(size * (1 - inset * 2))).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: inset ? '#faf8f2' : '#00000000' } })
    .composite([{ input: inner }]).png().toFile(`public/${file}`);
}
await icon('favicon-32.png', 32, 0);
await icon('apple-touch-icon.png', 180, 0.14);
await icon('icon-192.png', 192, 0.14);
await icon('icon-512.png', 512, 0.14);

const font = (name, pkg) => `@font-face{font-family:${name};src:url(${pathToFileURL(createRequire(import.meta.url).resolve(`@fontsource-variable/${pkg}/files/${pkg}-latin-wght-normal.woff2`))})}`;
const html = `<!doctype html><meta charset="utf-8"><style>${font('N', 'newsreader')}${font('D', 'dm-sans')}
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#faf8f2;color:#292929;font-family:D}
.c{padding:72px 80px}.b{display:flex;align-items:center;gap:18px;font:500 44px N}.b svg{width:60px;height:60px}
h1{font:500 76px/1.08 N;letter-spacing:-.018em;margin:64px 0 24px;max-width:900px}p{font-size:28px;color:#686868;margin:0}
.r{position:absolute;left:80px;right:80px;bottom:74px;height:4px;background:#ebaf20}
.r i{position:absolute;top:-10px;width:16px;height:16px;border-radius:50%;background:#faf8f2;border:4px solid #e97812}</style>
<div class="c"><div class="b">${mark}Lattice</div><h1>Design Systems, Intelligently Defined.</h1><p>Machine-readable component specifications, validation and documentation.</p></div>
<div class="r">${[0, 25, 50, 75, 100].map((x) => `<i style="left:calc(${x}% - 12px)"></i>`).join('')}</div>`;

const dir = mkdtempSync(join(tmpdir(), 'lattice-og-'));
const page = join(dir, 'og.html');
writeFileSync(page, html);
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--user-data-dir=${join(dir, 'profile')}`, '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=3000', `--screenshot=${resolve('public/og.png')}`, pathToFileURL(page).href], { stdio: 'ignore', timeout: 60000 });
rmSync(dir, { recursive: true, force: true });
console.log('Assets written to public/.');
