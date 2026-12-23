# Brands and governance

## Brands

A brand lists only its differences: token values and variants. It inherits from the shared system or from another brand, and the nearer value wins. Choose a brand on the Export screen to get its files. Every exporter works on the applied result, so nothing needs to know about brands.

## Health

**Automated checks** are computed from the files: validation, accessibility rules, missing documentation, token consistency, deprecated usage and changes since the last local release. They do not show that anything is accessible or compliant.

**Human reviews** (accessibility, design, content) are recorded by a person, with their name. A review goes out of date when its component changes. Nothing automated ever creates one. Names are typed, not verified.

**Adoption** comes from scanning your own source code:

```
npm run usage -- system.lattice.json ../your-app
```

It counts component tags and writes `usage.json`, which you open on the Health screen. Nothing is collected from running apps.
