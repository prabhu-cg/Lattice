# Moving from V1.0 to V1.1

There is nothing to convert.

- The project format stays `1.1.0`, the one V1.0 already writes. Projects in browser storage and exported files open unchanged.
- Files in format `1.0.0` are still migrated on open, with the original kept as a backup.
- No storage or schema change, so returning to V1.0 keeps your data. Imported components are ordinary components.

After updating the code, run `npm install` once for the new dependencies.

Changes you may notice: generated Markdown has new sections (Overview, Usage, Variants, Related components) and guidance marked *Worked out from the specification*. Your own text is unchanged.
