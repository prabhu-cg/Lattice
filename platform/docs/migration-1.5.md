# Moving to 1.5

**Nothing to convert.** The project format stays 1.1.0, existing browser projects and exported files open as before, and every earlier export and the local MCP server work unchanged. Registries are stored separately, so returning to an earlier build leaves projects untouched (it just does not show registries).

To turn an existing exported project into a first release:

```sh
npm run registry -- init acme.registry.json acme.lattice.json --name "Acme"
```

or open the project in the app and choose **Publish**. The first release takes the design system's version by default.

Back up registries by downloading the registry file, as you do projects.
