const env = import.meta.env;

export const site = {
  name: 'Lattice',
  tagline: 'Design Systems, Intelligently Defined.',
  category: 'Generative Design System Engineering Platform',
  contactEmail: (env.PUBLIC_CONTACT_EMAIL ?? '').trim(),
  formEndpoint: (env.PUBLIC_FORM_ENDPOINT ?? '').trim(),
  /** Public issue tracker: how to reach us while there is no form or address. */
  issuesUrl: (env.PUBLIC_ISSUES_URL ?? 'https://github.com/prabhu-cg/Lattice/issues').trim(),
  /** Address of the app preview. Every link to it is hidden when empty. */
  appUrl: (env.PUBLIC_APP_URL ?? '').trim(),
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
