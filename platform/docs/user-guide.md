# User guide

Lattice runs in your browser. There is no account, and nothing is uploaded.

## Projects

The first screen lists your projects, most recently opened first.

- **New project** starts from starter foundations (colour with light and dark themes, type, spacing, radius, border, elevation, breakpoints, motion) or from nothing.
- **Import project** reads a Lattice project in JSON or YAML. You can also drop the file on the page.
- **Open the demo** creates Meridian UI, a system with eleven components. If you have already edited it, your version opens.
- Rename, duplicate or delete from the buttons on each row. Deleting cannot be undone, so export first if in doubt.

## Saving

Changes save automatically; the top bar shows the state. **Undo** and **Redo** (or ⌘Z and ⇧⌘Z outside a text field) cover the last 50 changes since you opened the project.

If the same project is changed in two tabs, the second is told and offered **Keep mine as a copy** or **Discard mine and reload**. Nothing is overwritten silently.

Projects live in this browser's storage. Clearing site data, or the browser reclaiming space, removes them. **Export the complete project** to keep a backup.

## Foundations and tokens

Each foundation lists its tokens with a sample of the value in every theme. Select a token to edit it.

- **Name:** dot-separated, lowercase words with hyphens. The id never changes, so renaming breaks nothing.
- **Tier:** *global* holds a value, *semantic* names a purpose and aliases a global, *component* belongs to one component.
- **Value:** its own value or an alias of another token of the same type, per theme.
- A token in use cannot be deleted or change type. The panel says where it is used.

## Components

**Add component** offers the templates (Button, Icon Button, Text Input, Checkbox, Radio, Select, Badge, Alert, Card, Dialog, Tabs), a blank component, or a component file. A template adds any starter tokens it needs and never changes tokens you already have.

A component has three views.

- **Design:** the preview, its controls, and the properties panel. Preview controls only change what you see. The panel changes the specification; choose what to edit from its list.
- **Code:** the canonical JSON beside the preview. Edit and **Apply changes**; invalid JSON is refused with the reason. TypeScript, JSON Schema and Markdown views are read-only.
- **Docs:** generated Markdown beside your own notes. Notes are exported in a separate, marked section.

How the preview reads a component:

- Each anatomy part is drawn as its **Preview as** type (box, text, heading, icon, input, checkbox, radio, select, list).
- A text part shows the slot that fills it, or a property with the same name.
- `checked`, `disabled`, `invalid`, `value`, `placeholder`, `type` and `selected` properties drive the matching controls.
- A list's items come from a comma-separated text property.
- A slot that accepts a component draws the real component it names.

It is a specification preview, not your framework's rendering.

## Validation and export

**Validation** lists every problem with a link to its editor. Errors block export; warnings do not.

| Export | Result |
|---|---|
| Complete project | `.lattice.json`; re-imports with the same ids |
| Design tokens | DTCG 2025.10 JSON, one file per theme |
| CSS | custom properties on `:root`, dark theme under `[data-theme="dark"]` |
| Documentation | Markdown per component |
| JSON Schemas, TypeScript | the properties of each component |

A single component exports from its own page. While errors remain, the export page offers a draft backup of the project so unfinished work is not trapped.

## Bringing in an existing system

**Import** reads DTCG tokens, Lattice JSON, Storybook metadata, TypeScript definitions, CSS custom properties and Figma. You get an analysis first and decide, item by item, what to add, map, replace or skip. Details and limits are in [import](import.md).

For a clean start, create the project from nothing and import into it.

## Code and agent context

- A component's **Code** view also shows React and Vue source; see [adapters](adapters.md).
- **Export → AI context** writes plain Markdown and JSON for people or agents. No AI service is involved.
- The optional local [MCP server](mcp.md) reads an exported project.

## Publishing and versions

**Publish** makes a numbered release of the project in a registry, after showing what changed and the lowest version allowed. **Registries** (in the menu) searches components, compares releases, deprecates, and downloads packages and a documentation site. See [registry](registry.md) and [publishing](publishing.md).

## GitHub

Optional: keep the design system in your own repository, reviewing every file before it is written. See [GitHub](github.md).

## Not included

Writing back to Figma or Storybook, Angular or Web Component adapters, a registry hosted by Lattice, collaboration. See the [roadmap](roadmap.md).
