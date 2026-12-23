# Deployment

One static site: the website, with the app under `/app/`. No server, database or secret.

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

## Other static hosts

Upload `website/dist`. For a subpath, build with `BASE_PATH=/your-path`.
