# Registry, versions and packages

A **registry** holds numbered releases of one design system (one workspace). Registries are private and local by default: they live in the browser, in a database separate from projects, or in a `*.registry.json` file.

## Publishing

In a project, choose **Publish**. The first time, create a registry. Lattice compares the project with the latest release and shows:

- every change, grouped as breaking, additive or fix;
- the lowest version number allowed;
- component versions it will raise;
- dependency ranges it will rewrite because a component's new version falls outside them.

A release needs a valid project. A breaking release needs migration notes (prereleases such as `2.0.0-beta.1` do not).

### What counts as what

| Level | Examples |
|---|---|
| major | component, property, slot, event, part, state, variant or token removed; property, slot, event, component or token renamed; type or default changed; something becomes required; an allowed value, theme value or keyboard key removed; role or CSS prefix changed |
| minor | something optional added; a token value changed; something deprecated; a dependency added |
| patch | descriptions, documentation, styling and dependency ranges |

This is a comparison of specifications. It cannot know that a visual change will upset a layout: write it in the notes.

### Component versions

Each component is versioned on its own, independently of the release and of the workspace revision. An unchanged component keeps its version. A changed one is raised at least by the size of its change, never below the highest number it has had in the registry. You may set a higher number in the project.

## Immutability

A published release cannot be edited, replaced or removed. Each carries a SHA-256 of its content; opening a registry file checks every one. The browser store, registry import and GitHub export all refuse anything that would drop or alter a release. To fix a mistake, publish a new version.

The hash detects edits and damage. It is not a signature: someone who rewrites a file can recompute it. Trust a registry file as far as you trust where it came from. Deleting a whole registry from the browser removes it, after a confirmation.

## Finding components

**Registries** lists them. Inside one you can search, filter by category and status, pick a release, compare any two releases, and copy a reference.

### References

```text
lattice:reg_acme-1a2b3c/Button@^2.0.0
```

The range applies to the component's version. Resolution takes the newest match, then its required dependencies and required slot components **from the same release**, so what you get was published together, with the tokens they use.

## Deprecation

Deprecate a component from the latest release, with a reason and optionally a replacement. The notice is recorded on the registry, not inside a release, so no release changes. It shows in discovery, documentation, package manifests, the changelog and the MCP server, and cannot be withdrawn. A component's own `deprecated` status, and deprecated properties and tokens, are part of each release.

## Packages

**Download** in a registry builds, for any release: the complete design system, components, tokens, documentation, React or Vue. Each zip holds `lattice-manifest.json`: release version and hash, components with versions, dependencies and deprecations, and every file with its size, SHA-256 and Git blob id.

## Command line

From `platform/`:

```sh
npm run registry -- init acme.registry.json acme.lattice.json --name "Acme"
npm run registry -- publish acme.registry.json acme.lattice.json --version 2.0.0 --notes "…" --migration "…"
npm run registry -- verify acme.registry.json
npm run registry -- docs acme.registry.json ./site
npm run registry -- package acme.registry.json ./out --type tokens --version 1.0.0
```

Without `--version`, the lowest allowed is used. `docs` and `package` never overwrite a file. `publish` works on the project file you pass and does not rewrite it; component versions raised during publishing are stored in the release.
