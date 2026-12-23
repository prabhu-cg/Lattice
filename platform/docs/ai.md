# AI assistance

Off until you supply a provider and a key. Choose Claude, Groq, a model on your own computer, or any other OpenAI-compatible service. The model must support structured (JSON Schema) replies.

| Task | Can change the project |
|---|---|
| Create a component; suggest properties, variants, states; draft documentation; suggest accessibility behaviour; propose token mappings | Yes, after you approve |
| Analyse the library; suggest merges; write a migration plan | No, text only |

- The reply is never saved as it stands. It is rebuilt into the canonical model, validated, and shown as a list of changes.
- Generated components start as `draft`, tagged `ai-generated`. Documentation a person wrote is not overwritten.
- Keys stay in the page's memory and are forgotten on reload. Requests go from your browser to the service you chose, with the parts of the project the task needs. Read that service's data terms.
- Claude requests use `claude-opus-5-6` unless you change it, with the server-side fallback for declined requests. That model needs 30-day data retention on your account.
- Some services do not accept requests from a browser (CORS).
