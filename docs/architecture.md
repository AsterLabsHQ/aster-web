# Web architecture

Aster Web is one client-side application built from reviewed first-party packages. The server decides permissions, workflow state, scheduling and validation. Missing server behavior is a release prerequisite.

## Ownership and imports

| Location                          | Responsibility                                                                                               | Allowed application dependencies                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| apps/web                          | Bootstrap, router, failure boundaries and composition                                                        | Domain entry points, platform, UI and i18n. Only the composition root wires transport.                       |
| apps/storybook                    | Interactive component examples                                                                               | UI, i18n, grid, timeline, board, node-flow, view-query, markdown, editor, identity and work-items            |
| packages/grid, packages/timeline  | Reserved virtualized renderers                                                                               | UI, tokens, React and TanStack Virtual. Grid uses Table. Timeline may compose grid.                          |
| packages/node-flow                | Layout and selection for one item in the [workflow graph](node-flow.md)                                      | UI, tokens and React                                                                                         |
| packages/board                    | The virtualized board of cards in columns. See [the board](board.md).                                        | Grid (selection and windows), UI, tokens and React                                                           |
| packages/view-query               | The model of a view's filter, sort and groups, and the toolbar that edits it                                 | UI and React                                                                                                 |
| packages/markdown                 | Reads, writes and shows the Markdown of comments. See [the contract](markdown.md).                           | UI, React, and the `mdast` and `micromark` libraries, which nothing else may import                          |
| packages/editor                   | The [composer](editor.md) for comments. Its entry is small and loads the editor when it is shown.            | UI, markdown, React and Tiptap, which nothing else may import                                                |
| domains/identity                  | Session lifecycle, and the [sign-in and invitation pages](entry.md)                                          | Platform, UI and i18n                                                                                        |
| domains/work-items                | The [work item page](work-items.md): table, Gantt chart, board and detail drawer over the data of its caller | UI, i18n, node-flow, view-query, markdown and editor. Only its `views/` may import grid, timeline and board. |
| packages/platform                 | Scoped query clients, resource ownership and the shell browser adapter                                       | No domain imports                                                                                            |
| packages/transport                | Runtime configuration and controlled requests                                                                | Zod                                                                                                          |
| packages/ui                       | Owned controls, scope and overlay host                                                                       | Tokens and approved interaction and style libraries                                                          |
| packages/tokens and packages/i18n | Generated design values and localized messages                                                               | No domains or network                                                                                        |
| tooling and tests                 | Policy checks and test harnesses                                                                             | Kept outside production bundles                                                                              |

Each implementation has a TypeScript project and a public package entry. Tests and Node configuration have their own projects. Introduce a separate Worker project when adding the first Worker. Package exports define the public surface. No path aliases into other packages are allowed. Domains communicate through capabilities injected by the shell.

## Reads, writes and identity

Every authenticated principal receives a new QueryClient. Keys start with tenant, member and session epoch. Retire the previous query scope before publishing a masked state. Advance the epoch, abort work and dispose producers before draining each cache independently. Retired clients ignore late setQueryData calls. Their caches reject builds, adds and new subscriptions. ResourceOwner.run prevents late commits through its own callback. Mutation success callbacks can still run after retirement. Guard their effects by owner or generation before the first business write. Publish the masked state before notifying a snapshot of listeners. Collect synchronous failures across notifications and all cleanup steps before reporting them. Active routes own their subscriptions and pending tasks. A route releases its resources on exit. Sensitive data stays out of links and diagnostics.

Only authorized adapters access the network. Transport captures request options once, validates the serialized payload and checks preconditions, CSRF and idempotency headers before sending. Requests honor caller cancellation and a timeout. Check status, media type and body before decoding. A typed HTTP error carries status, code, optional request ID and a nullable recovery action. Only a recognized 409 conflict can authorize recovery. Keep CSRF material in memory and use a server-issued HttpOnly session cookie.

Creation uses an idempotency key. Updates compare opaque caller revisions for equality. Configuration changes check the expected configuration revision. Submission binds the caller's submission revision, attempt and idempotency key. On conflict use the recovery action, such as re-reading and comparing a revision, rebuilding a window or repeating a preview. Never retry a changed payload with the same key. Bind confirmation to the preview hash. Acceptance requires a subsequent read before reporting completion. Only reversible field edits qualify for optimistic display.

## Interaction and loading

The [design system](design-system.md) uses DTCG primitive, semantic and component tokens. The resolver selects the theme before alias resolution. The generator checks contrast and produces CSS, typed names, a scoped canvas accessor and the [token reference](design-tokens.md). UI owns the curated Lucide entry and self-hosts the Inter variable Latin subset. CJK uses system fonts in the product and pinned Noto Sans SC in screenshots. Domains, tokens and i18n compile without DOM libraries. The platform exposes cancellation through a DOM-free signal protocol. Host policy follows TypeScript member declarations, with file-specific grants and registered geometry calls. The browser adapter mounts the shell root without exporting an element. Both builds share a Tailwind entry with explicit UI, token, Web and domain sources. Web styles cannot depend on a story. The shared translation catalog supplies the text passed to UI controls. Components expose semantic properties. Business layouts use an exact class list. Overlay content mounts within its theme and density host. Keyboard focus owns the outline, errors own the border, selection owns the background and highlighting owns the overlay. Localized strings come from English and Simplified Chinese catalogs.

Render localized titles for load and failure states. Preserve the open tab on import failure. Offer an explicit reload and avoid inferring a release change from an import rejection.

Only registered literal imports may start deferred capabilities. The shell accesses host globals through the platform browser adapter. Compare the two module views and import edges emitted by the same build. Resolve reviewed package exports independently under production conditions and require exact dependency file membership. The network test expects one GET per resource with its assigned type and startup phase. Its network boundary is the successful configuration response. Configuration decoding is asserted separately. The shell has a 280 KiB gzip JavaScript budget and a 75 KiB CSS budget. Other budgets remain unverified until their routes exist. Keep expensive renderers, editors and Workers outside initial closures. Release inactive resources and bound retained views before expanding workloads.

## Delivery phases

1. Establish the shell, policy gates and browser checks. Then compare renderer prototypes, keyboard behavior, scheduling accuracy and long sessions.
2. Introduce verified identity, organization switching, projects and core record workflows. Exercise revocation and principal changes against disposable real tenants.
3. Add configurable forms, workflow collaboration, boards and bulk operations.
4. Introduce cross-project planning, timeline and analytics.
5. Expand identity and real-time services, followed by sandboxed extensions, collaborative editing and media review.

Run pairwise Chromium page coverage and all eight overlay combinations on pull requests. Scheduled and candidate checks expand each sample to three engines across the two themes, densities and languages. Human testing covers screen readers, IME composition, Safari and zoom.

## Frontend checks

Browser tests run the production app under a strict Content Security Policy that blocks inline scripts and `eval`. Runtime configuration uses Zod with JIT disabled.

The workspace, type graph and source checks reconcile manifests with lock importers and package entries. The supply inventory compares the entire locked graph with the lock-only SBOM, then excludes the platform-skipped optional packages reported by the installer from both delivered inventories. Include production and development packages. Read license identifiers from the installed package manifests. Publish only the two checked inventory files.

The browser gate checks the event mode, the independent case list, both numbered reports and recorded baseline comparisons for each project, suite and case. Pull requests and branch pushes use the smaller suite. Tags, scheduled and manual runs use the full suite. Failed `browser` shards upload `test-results/**/*.png` and the page snapshot `error-context.md` of each failed test as `browser-failures-<shard>` for 7 days without write permissions or automated commits; to adopt a CI rendering when local and `windows-2025` rasterization differ, run `workflow_dispatch`, download `browser-failures-*`, review `-actual.png` against `-diff.png`, and commit `-actual.png` into `tests/browser/baselines/<engine>/` only when the difference is pure rasterization. The required workflow rejects any unsuccessful foundation, supply or browser job before invoking repository scripts. Review repository protections independently.
