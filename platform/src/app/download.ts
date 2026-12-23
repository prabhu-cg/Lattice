import type { ExportFile } from '../modules/export/index.ts';

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One file downloads as itself; several arrive as a zip. */
export async function download(files: ExportFile[], archive: string) {
  const [first, ...rest] = files;
  if (!first) return;
  if (!rest.length) return save(first.name, new Blob([first.contents], { type: first.mediaType }));
  const { zipSync, strToU8 } = await import('fflate');
  const bytes = zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.contents)])));
  save(`${archive}.zip`, new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
}
