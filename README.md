# Lattice marketing website

**Design Systems, Intelligently Defined.** The marketing site for Lattice, kept separate from the product repository.

Astro (static output) with React components rendered at build time. No framework runtime is sent to the browser; three small scripts handle the theme, menu, tabs and form.

## Local setup

Needs Node 22.12 or newer.

```sh
npm install
cp .env.example .env   # optional, see Configuration
npm run dev            # http://localhost:4321
```

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm run preview` | Static build into `dist/`, then serve it |
| `npm run check` | Type check |
| `npm test` | Unit and contrast tests |
| `npm run test:site` | Link and metadata checks on `dist/` |
| `npm run verify` | All of the above, in order |
| `npm run assets` | Regenerate icons and the social card (needs Chrome) |

## Where things live

| Path | Contents |
|---|---|
| `src/content/roadmap.ts` | Releases and their **statuses**. Capability badges follow these. |
| `src/content/platform.ts`, `spec.ts`, `site.ts` | Pillars, capabilities, the example specification, navigation and contact |
| `src/styles/tokens.css` | Every colour, light and dark. See `DESIGN.md`. |
| `src/components/diagrams/` | SVG illustrations |
| `src/components/product/` | Concept mockups of the planned interface |

## Configuration

See `.env.example`. All values are public, so never add secrets.

The early-access form has three states:

1. `PUBLIC_FORM_ENDPOINT` set: posts JSON and reports success only on a 2xx response. The service must accept cross-origin JSON requests.
2. Only `PUBLIC_CONTACT_EMAIL` set: opens an email draft, clearly labelled as a fallback.
3. Neither set: the form says requests are not open, and the submit button is disabled.

Set at least one before launch. The hidden honeypot field stops only simple bots; turn on your form service's own spam filtering and rate limiting.

## Deployment

**Vercel:** import the repository. The Astro preset needs no changes. Add the variables from `.env.example` in Project Settings and set `PUBLIC_SITE_URL` to your domain.

**GitHub Pages:** in Settings, Pages, choose "GitHub Actions". Add the values as repository **variables** (not secrets). For a project site set `PUBLIC_SITE_URL=https://<user>.github.io` and `BASE_PATH=/<repo>`. A push to `main` runs `.github/workflows/pages.yml`.

## Testing

`npm run verify` covers types, form validation, content integrity, colour contrast, internal links, anchors, ARIA references and page metadata.

Check by hand before a release:

- Keyboard only: skip link, navigation, mobile menu (Escape closes it), tabs (arrow keys, Home, End), form.
- Widths 360, 768, 1280 and 1440, in both themes.
- With reduced motion turned on.
- The form in each of its three states, including a failing endpoint.
- Lighthouse on `npm run preview`.

## Notes

- There are no analytics, cookies or third-party scripts, so there is no cookie banner. Add disclosure and consent before adding any of them.
- Structured data is limited to `Organization`. `SoftwareApplication` should wait until there is released software.
- Product images are concept mockups; keep them labelled until real screenshots exist.
