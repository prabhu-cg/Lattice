# Documentation publishing

A registry becomes a static site: overview, a page per component, a token reference with every theme, changes and migration notes per release, search, a version menu and Markdown copies.

```text
latest/components/button.html     follows the newest release
2.0.0/components/button.html      always that release
latest/tokens.html#tok_…          one token
```

These paths are stable, so they can be shared. Build it from **Download → Documentation site** (choose light, dark or the reader's preference), from `npm run registry -- docs`, or serve it with the [Lattice server](hosted-mcp.md).

## Public and private

| | Static host | Lattice server |
|---|---|---|
| Private registry | **no access control of its own**; put it behind your host's sign-in | token with the `docs` scope |
| Public registry | readable by anyone | without a token only if `publicDocs` is on |

"Public" alone publishes nothing: you still have to upload the files or run a server. Private sites include `noindex` and a `PRIVATE.txt` reminder; neither protects anything.

Pages carry a Content-Security-Policy, have no inline script or style, and escape all text from the design system. They work without JavaScript except for search, which needs the files to be served over HTTP or opened from disk.
