# Lattice

**Design Systems, Intelligently Defined.**

| Folder | Contents |
|---|---|
| [`website/`](website/README.md) | Marketing site (Astro, static) |
| [`platform/`](platform/README.md) | The product: canonical model, schemas, validation, the component studio (React, Vite), importers, code adapters, registries and versioned releases, a local MCP server and an optional self-run server |

`PRODUCT.md` and `DESIGN.md` at the root apply to both.

## Running it

Needs Node 22.18 or newer.

```sh
npm install
cp website/.env.example website/.env     # optional; set PUBLIC_APP_URL=http://localhost:5180
cp platform/.env.example platform/.env   # optional
npm run dev                              # website :4321, app :5180
npm run verify                           # types, tests, sample validation, build, link checks
npm run test:e2e                         # browser tests; needs Google Chrome
```

## Deployment

`npm run build` produces one static site in `website/dist`, with the app at `/app/`.

**Vercel:** import the repository; `vercel.json` sets the build. Steps are in [platform/docs/deployment.md](platform/docs/deployment.md).
