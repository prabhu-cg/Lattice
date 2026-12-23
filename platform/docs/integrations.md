# Integrations

All are optional and none is needed to use Lattice.

| System | Today | How |
|---|---|---|
| Figma | Import variables and components | Your own token, in your browser ([import](import.md)) |
| Storybook, TypeScript, CSS, DTCG | Import | Files you choose |
| GitHub | Branch and pull request with packages | Your own token ([github](github.md)) |
| Documentation platforms | Static site and Markdown export | Host the files anywhere ([publishing](publishing.md)) |
| MCP-compatible AI clients | Read-only server, local or self-run | [mcp](mcp.md), [hosted](hosted-mcp.md) |
| CI/CD | Command line check | Below |

Not built: pushing back to Figma, a Storybook add-on, and publishing into a third-party documentation product. Each would be another adapter over the canonical model.

## CI check

```
npm run ci:check -- system.lattice.json --strict --require-docs --registry system.registry.json
```

Exit code 1 on validation errors; with `--strict`, on warnings or deprecated usage; with `--require-docs`, on incomplete documentation; with `--registry`, on a breaking change without a new major version of the design system.

```yaml
# .github/workflows/design-system.yml, in the repository that holds your project file
name: Design system
on: [pull_request]
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: actions/checkout@v5
        with: { repository: prabhu-cg/Lattice, path: lattice }
      - uses: actions/setup-node@v5
        with: { node-version: 24 }
      - run: npm ci
        working-directory: lattice
      - run: npm run ci:check -w platform -- "$GITHUB_WORKSPACE/system.lattice.json" --strict
        working-directory: lattice
```
