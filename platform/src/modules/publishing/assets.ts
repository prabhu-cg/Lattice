export const siteCss = `:root{color-scheme:light dark;--bg:light-dark(#fff,#17171a);--panel:light-dark(#f7f6f1,#202024);--text:light-dark(#222,#eceae4);--muted:light-dark(#5f5f5f,#b0ada4);--line:light-dark(#ddd9cd,#3a3a3f);--link:light-dark(#7a5200,#f0b93a);--warn:light-dark(#fff1d6,#3d2f10)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:1rem/1.6 system-ui,sans-serif}
a{color:var(--link);text-underline-offset:.2em}:focus-visible{outline:2px solid var(--link);outline-offset:2px}
h1,h2{font-family:Georgia,serif;font-weight:500;line-height:1.2;text-wrap:balance}h1{font-size:2rem;margin:0 0 .25rem}h2{font-size:1.35rem;margin:2.25rem 0 .75rem}
.skip{position:absolute;left:1rem;top:-5rem;background:var(--panel);padding:.5rem 1rem}.skip:focus{top:.5rem}
header{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;padding:.75rem 1.25rem;border-bottom:1px solid var(--line);background:var(--panel)}
.brand{font:500 1.25rem Georgia,serif;color:var(--text);text-decoration:none;margin-right:auto}
.search{position:relative;display:flex;gap:.5rem;align-items:center}.search[hidden]{display:none}
input{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:.3rem .6rem;max-width:14rem}
#results,.versions ul{position:absolute;right:0;top:calc(100% + .25rem);z-index:2;list-style:none;margin:0;padding:.375rem;min-width:14rem;max-height:60vh;overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:11px}
#results[hidden]{display:none}#results a,.versions a{display:block;padding:.25rem .5rem}
.versions{position:relative}.versions summary{cursor:pointer}
.shell{display:grid;grid-template-columns:14rem minmax(0,1fr)}nav{border-right:1px solid var(--line);padding:1rem}nav ul{list-style:none;margin:0;padding:0}nav a{display:block;padding:.2rem .5rem;border-radius:8px;color:var(--text);text-decoration:none}nav a:hover{background:var(--panel)}nav a[aria-current=page]{background:var(--panel);font-weight:700}nav h2{font:600 .875rem system-ui,sans-serif;color:var(--muted);margin:1.25rem 0 .25rem .5rem}
main{padding:1.5rem clamp(1rem,4vw,3rem) 4rem;max-width:64rem;min-width:0}
.meta,.muted{color:var(--muted)}.lead{font-size:1.125rem}.banner{background:var(--warn);border-radius:11px;padding:.75rem 1rem}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:.45rem 1rem .45rem 0;border-bottom:1px solid var(--line)}
code,pre{font-family:ui-monospace,Menlo,monospace;font-size:.875em}pre{white-space:pre-wrap;background:var(--panel);padding:1rem;border-radius:11px}
.swatch{display:inline-block;width:1rem;height:1rem;margin-right:.4rem;border:1px solid var(--line);border-radius:5px;vertical-align:-2px}
@media (max-width:700px){.shell{grid-template-columns:minmax(0,1fr)}nav{border-right:0;border-bottom:1px solid var(--line);order:2}}
`;

export const siteJs = `(() => {
  const box = document.querySelector('.search');
  const input = document.querySelector('#search');
  const results = document.querySelector('#results');
  const entries = window.LATTICE_SEARCH || [];
  if (!box || !entries.length) return;
  box.hidden = false;
  input.addEventListener('input', () => {
    const words = input.value.toLowerCase().split(/\\s+/).filter(Boolean);
    results.replaceChildren();
    results.hidden = !words.length;
    if (!words.length) return;
    const found = entries.filter((e) => words.every((w) => e.w.includes(w))).slice(0, 20);
    for (const e of found.length ? found : [{ t: 'Nothing found' }]) {
      const item = document.createElement('li');
      if (e.u) {
        const link = document.createElement('a');
        link.href = document.body.dataset.root + e.u;
        link.textContent = e.k + ': ' + e.t;
        item.append(link);
      } else item.textContent = e.t;
      results.append(item);
    }
  });
  addEventListener('keydown', (event) => { if (event.key === 'Escape') { input.value = ''; results.hidden = true; } });
})();
`;
