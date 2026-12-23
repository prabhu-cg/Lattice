# Deployment

One static site: the website, with the app under `/app/`. No server, database or secret is needed; the [Lattice server](hosted-mcp.md) is a separate option.

## Build

```sh
npm ci
npm run verify   # types, unit tests, sample validation, build, link checks
npm run build    # output: website/dist
```

## Vercel

`vercel.json` at the repository root already sets the build command and output directory.

1. Import the repository in Vercel and keep the root directory as the repository root.
2. Set `PUBLIC_SITE_URL` to the final address. Set the optional form and contact variables from `website/.env.example`.
3. Deploy. The app is at `/app/`.

The app uses hash routes, so no rewrite rules are needed. Projects are stored per origin: moving to another domain does not move them, and preview deployments each have their own. Export before changing domains.

## V1.1

Nothing new to configure. The import screen is a separate script loaded when first opened. The MCP server is not deployed; it runs on each user's machine from a copy of the repository. If you add a Content-Security-Policy, allow `connect-src https://api.figma.com` for the live Figma read.

Existing data needs no conversion: see [moving to 1.1](migration-1.1.md).

## V1.5

Nothing new to configure for the website and app. GitHub export calls `https://api.github.com`, so allow it in `connect-src` if you add a Content-Security-Policy. The [Lattice server](hosted-mcp.md) is optional and runs on your own host, not on Vercel. Existing data needs no conversion: see [moving to 1.5](migration-1.5.md).

## Other static hosts

Upload `website/dist`. For a subpath, build with `BASE_PATH=/your-path`.

Cloud workspaces are optional and set up separately: see [cloud.md](cloud.md).
