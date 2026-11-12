# Documentation

Read this index before you change the architecture or a module boundary.

| Document | Purpose |
| --- | --- |
| [Product brief](../PRODUCT.md) | Product users, purpose, scope, and constraints |
| [Planning](planning.md) | Problem, goals, scope, risks, and delivery phases |
| [Requirements](requirements.md) | Functional and non-functional requirements |
| [Architecture](architecture.md) | System shape, module map, layer rules, and core flows |
| [Database diagram](database.dbml) | Entity relationship diagram and table reference |
| [Identity module](../packages/core/src/modules/identity/README.md) | Reference vertical slice and public API |
| [Role matrix](role-matrix.md) | Permissions and data scope for the five roles |
| [Admin pages](admin-pages.md) | Admin route map, page anatomy, states, and phases |
| [Domain glossary](domain-glossary.md) | Shared terms for the internship domain |
| [UI system](ui-system.md) | shadcn-svelte components, Superforms patterns, and theme tokens |
| [Decisions](decisions.md) | Architecture decision records |
| [Progress](progress.md) | Current implementation status |
| [Handoff](handoff.md) | Session handoff and next steps |
| [Agent domain notes](agents/domain.md) | Domain document rules for engineering skills |
| [Agent issue tracker](agents/issue-tracker.md) | GitHub issue and pull request workflow |
| [Agent triage labels](agents/triage-labels.md) | Triage label mapping |

## Rules

- Read this index and the relevant document before you code.
- Read [../PRODUCT.md](../PRODUCT.md) before you change the product scope.
- Read [planning.md](planning.md) and [requirements.md](requirements.md) before you change a module boundary.
- Keep the root README short.
- Link with file paths. Do not use line numbers.
- Do not paste large code blocks. Link to the source file.
- Do not put secrets or real personal data in a document.
- Update [progress.md](progress.md) when a milestone changes.
- Update [handoff.md](handoff.md) at the end of a session.
- Add a decision to [decisions.md](decisions.md) when a design choice affects more than one module.
