# React and Vue adapters

In the studio, **Code** shows the generated component and **Export** downloads it with its stylesheet, an example, `tokens.css` and a mapping table. **Export → React components** or **Vue components** does every component.

The output is a starting point built from the specification. It is not your published component library.

| Concern | React | Vue 3 (3.5+) |
| --- | --- | --- |
| Properties | Typed props | `defineProps` with defaults |
| Slots | Props (`string` or `ReactNode`) | Named slots |
| Events | `onName` callbacks | `emit('name')` |
| Variants | `data-*` attributes and CSS | the same |
| States | `data-*`, `:hover`, `:focus-visible`, `aria-*` | the same |
| Tokens | CSS variables from `tokens.css` | the same |

Set `implementations[].exportName` and `propMap` on a component to use your own names for the component and its props.

## What is not generated

Read `*.mapping.md` for each component; it marks every keyboard interaction as implemented, native or not implemented. In particular:

- Dialogs: no focus trap, initial focus or inert background.
- Selects: the specification has no option list, so you supply the `<option>` elements.
- Events with no obvious source in the markup are declared and left unwired.
- Controlled values (`value`, `checked`, `open`, `selected`) stay with the caller.

Tests type-check the React output in strict mode and server-render both frameworks for all eleven templates. The Vue output is compiled but not type-checked, and neither output is driven in a browser.
