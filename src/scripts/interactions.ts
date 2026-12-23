/* Theme, mobile menu and tabs. No framework runtime is shipped. */
const root = document.documentElement;

const theme = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const syncTheme = () => {
  const dark = root.classList.contains('dark');
  theme?.setAttribute('aria-pressed', String(dark));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#252525' : '#faf8f2');
};
theme?.addEventListener('click', () => {
  const dark = root.classList.toggle('dark');
  try { localStorage.setItem('lattice-theme', dark ? 'dark' : 'light'); } catch { /* storage blocked: theme lasts this page */ }
  syncTheme();
});
syncTheme();

const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const menu = document.getElementById('mobile-menu');
if (toggle && menu) {
  const inert = () => [document.getElementById('main'), document.querySelector<HTMLElement>('footer')];
  const set = (open: boolean) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.hidden = !open;
    inert().forEach((el) => el && (el.inert = open));
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => (e.target as Element).closest('a') && set(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { set(false); toggle.focus(); }
  });
  window.matchMedia('(min-width: 1080px)').addEventListener('change', (e) => e.matches && set(false));
}

document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((group) => {
  const tabs = [...group.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const select = (index: number, focus = false) => {
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')!)?.classList.toggle('is-active', on);
    });
    if (focus) tabs[index]?.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (e) => {
      const last = tabs.length - 1;
      const next = { ArrowRight: i === last ? 0 : i + 1, ArrowDown: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, ArrowUp: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(next, true);
    });
  });
});
