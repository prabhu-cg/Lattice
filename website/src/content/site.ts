const env = import.meta.env;

export const site = {
  name: 'Lattice',
  tagline: 'Design Systems, Intelligently Defined.',
  category: 'Generative Design System Engineering Platform',
  contactEmail: (env.PUBLIC_CONTACT_EMAIL ?? '').trim(),
  /** Public issue tracker: how to reach us. */
  issuesUrl: (env.PUBLIC_ISSUES_URL ?? 'https://github.com/prabhu-cg/Lattice/issues').trim(),
  /** Where "Open Lattice" goes. The deployed site serves the app under /app/. */
  appUrl: (env.PUBLIC_APP_URL || `${(env.BASE_URL ?? '/').replace(/\/$/, '')}/app/`).trim(),
  social: [
    { label: 'GitHub', href: env.PUBLIC_GITHUB_URL ?? '' },
    { label: 'LinkedIn', href: env.PUBLIC_LINKEDIN_URL ?? '' },
    { label: 'X', href: env.PUBLIC_X_URL ?? '' },
  ].filter((link) => link.href),
};

/** `header` pages sit in the top bar. The mobile menu and footer list them all. */
export const nav = [
  { label: 'Platform', href: '/platform', header: true },
  { label: 'How It Works', href: '/how-it-works', header: true },
  { label: 'For Designers', href: '/for-designers' },
  { label: 'For Developers', href: '/for-developers' },
  { label: 'Roadmap', href: '/roadmap', header: true },
  { label: 'About', href: '/about' },
];
