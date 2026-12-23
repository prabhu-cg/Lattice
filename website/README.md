# Lattice marketing website

**Design Systems, Intelligently Defined.** The marketing site for Lattice, kept separate from the product repository.

Astro (static output) with React components rendered at build time. No framework runtime is sent to the browser; small scripts handle the theme, menu and tabs.

## Running it

Install and run from the repository root (see the root README). `npm run assets -w website` regenerates icons and the social card (needs Chrome).

## Where things live

| Path | Contents |
|---|---|
| `src/content/roadmap.ts` | Releases and their **statuses**. Capability badges follow these. |
| `src/content/platform.ts`, `spec.ts`, `site.ts` | Pillars, capabilities, the example specification, navigation and contact |
| `src/styles/tokens.css` | Every colour, light and dark. See `DESIGN.md`. |
| `src/components/diagrams/` | SVG illustrations |
| `src/components/product/` | Concept mockups of the planned interface |

## Deployment

See the root README.

## Testing

`npm run verify` (from the root) covers types, content integrity, colour contrast, internal links, anchors, ARIA references and page metadata.

Check by hand before a release:

- Keyboard only: skip link, navigation, mobile menu (Escape closes it), tabs (arrow keys, Home, End).
- Widths 360, 768, 1280 and 1440, in both themes.
- With reduced motion turned on.
- Lighthouse on `npm run preview -w website`.

## Notes

- There are no analytics, cookies or third-party scripts, so there is no cookie banner. Add disclosure and consent before adding any of them.
- Structured data is limited to `Organization`. `SoftwareApplication` should wait until there is released software.
- Product images are concept mockups; keep them labelled until real screenshots exist.
