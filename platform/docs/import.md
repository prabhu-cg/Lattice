# Importing an existing system

Open a project, then **Import**. Every source goes through the same steps: read, analyse, review, commit. Nothing changes until you press Import, the commit is one undo step, and a choice that would leave the project broken is refused as a whole.

| Source | Give it | What arrives | What does not |
| --- | --- | --- | --- |
| DTCG JSON | One file, or one per theme (`light`/`dark` in the name, or choose) | Tokens, groups, types, aliases, descriptions | `gradient`, `strokeStyle`, `transition`; references inside composite values; extra shadow layers |
| Lattice JSON | A project, token collection or component (format 1.0 or 1.1) | Tokens and components, keeping ids where they are free | Workspace and design-system settings |
| Storybook | `manifests/components.json` from a built Storybook, or `index.json` | Names, descriptions, react-docgen props, slots, `on…` events, story snippets | `index.json` has names only. Object, array and custom types |
| TypeScript | Files with `…Props` interfaces or type literals | String unions, booleans, numbers, strings, slots, events, JSDoc | Inherited and imported types; anything computed. Code is parsed, never run |
| CSS | Stylesheets | Variables on `:root`, `html`, `body`, `:host` and theme selectors; `var()` aliases | Component-scoped variables, `calc()`, keywords, gradients |
| Figma | Saved API responses, or a live read | See below | Layer styling |

Facts a source does not give are not invented. The component gets a placeholder such as "Not described by the source", the gap is listed under *Missing metadata* or *Potential accessibility gaps*, and its status is `draft`. Categories are guessed from names and can be changed in the review.

Storybook says its manifest is not a public API, so a new release may change it.

## Review choices

- **Add**: create it (a token can be renamed here).
- **Map to existing** / **Keep existing**: import nothing, and point imported references at the existing entity.
- **Replace**: overwrite the existing entity, keeping its id.
- **Add as a copy**, **Skip**.

## Figma

1. **Files.** Save the responses of `GET /v1/files/:key` and, on Enterprise, `GET /v1/files/:key/variables/local`, then choose them.
2. **Live read.** Paste a file link and your own personal access token. Scopes: `file_content:read`, and `file_variables:read` for variables. The token is sent to `api.figma.com` only and is not stored.

Read: component sets and components; variant, boolean, text, instance-swap and slot properties; top-level layer names; descriptions; documentation links; which components contain which; local variables with modes and aliases.

Limits:

- The variables API is available only to full members of Enterprise organisations. Without it, components are still imported and the screen says why variables were not.
- Rate limits depend on seat and plan. View and Collab seats can have as few as 20 file reads a month.
- Figma does not document whether its API accepts requests from a web page. The live read is tested against simulated responses, not a real Figma account. If the browser is refused, use files.
- Boolean variables, and string variables that are not font families, have no token type and are left out.

References: [Figma REST API](https://developers.figma.com/docs/rest-api/), [Storybook manifests](https://storybook.js.org/docs/ai/reference/manifests).
