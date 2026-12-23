# Lattice

**Design Systems, Intelligently Defined.**

| Folder | Contents |
|---|---|
| [`website/`](website/README.md) | Marketing site (Astro, static) |
| [`platform/`](platform/README.md) | The product: canonical model, schemas, validation and the preview app (React, Vite) |

`PRODUCT.md` and `DESIGN.md` at the root apply to both.

## Running it

Needs Node 22.18 or newer.

```sh
npm install
cp website/.env.example website/.env     # optional; set PUBLIC_APP_URL=http://localhost:5180
cp platform/.env.example platform/.env   # optional
npm run dev                              # website :4321, app :5180
npm run verify                           # types, tests, sample validation, build, link checks
```

## Deployment

`npm run build` produces one static site in `website/dist`, with the app at `/app/`.

**Vercel:** import the repository; `vercel.json` sets the build. Set `PUBLIC_SITE_URL` and the form variables from `website/.env.example`.

**GitHub Pages:** in Settings, Pages, choose "GitHub Actions", then add the repository variable `DEPLOY_PAGES=true`. The address and base path default to `https://<owner>.github.io/<repo>/`; override with `PUBLIC_SITE_URL` and `BASE_PATH` for a custom domain (`BASE_PATH=/`).
