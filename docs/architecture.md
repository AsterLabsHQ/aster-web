# Web architecture

Aster Web is one client-side application. A single deployment assembles reviewed first-party packages. The server decides permissions, workflow state, scheduling and validation. Missing server behavior is a release prerequisite.

## Ownership and imports

| Location                          | Responsibility                                                         | Allowed application dependencies                                                       |
| --------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| apps/web                          | Bootstrap, router, failure boundaries and composition                  | Domain entry points, platform, UI and i18n. Only the composition root wires transport. |
| apps/storybook                    | Interactive component contracts                                        | UI and i18n                                                                            |
| domains/identity                  | Session lifecycle                                                      | Platform                                                                               |
| packages/platform                 | Scoped query clients, resource ownership and the shell browser adapter | No domain imports                                                                      |
| packages/transport                | Runtime configuration and controlled requests                          | Schema validators                                                                      |
| packages/ui                       | Owned controls, scope and overlay host                                 | Tokens and approved interaction and style libraries                                    |
| packages/tokens and packages/i18n | Generated design values and localized messages                         | No domains or network                                                                  |
| contracts, tooling and tests      | Reviewed input, isolated generation, policy checks and test harnesses  | Kept outside production bundles                                                        |

Each implementation has a TypeScript project and a public package entry. Tests and Node configuration have their own projects. Introduce a separate Worker project when adding the first Worker. Package exports define the public surface. No path aliases into other packages are allowed. Domains communicate through capabilities injected by the shell. A future domain data layer can call explicitly approved operations from generated service clients. Those clients depend on transport.

## Reads, writes and identity

Every authenticated principal receives a new QueryClient. Keys start with tenant, member and session epoch. Retire the previous query scope before publishing a masked state. Advance the epoch, abort work and dispose producers before draining each cache independently. Retired clients ignore late setQueryData calls. Their caches reject builds, adds and new subscriptions. ResourceOwner.run prevents late commits through its own callback. Mutation success callbacks can still run after retirement. Guard their effects by owner or generation before the first business write. Publish the masked state before notifying a snapshot of listeners. Collect synchronous failures across notifications and all cleanup steps before reporting them. Active routes own their subscriptions and pending tasks. A route releases its resources on exit. Sensitive data stays out of links and diagnostics.

The [contract lock](../contracts/AGENTS.md) pins a private OCI manifest. Check the raw digest, ordered layers, inner hashes, annotations and schemas before generation. The registry authorizes browser operations and events independently. Only listed events receive standalone Ajv validators. Authorized operations contribute their methods, reachable types, request and response validators and the shared Error validator. Each callable operation declares CSRF, timeout, preconditions, idempotency, response format and conflict handling. The shell currently consumes no operations or events, so there is no generated SDK.

Transport owns frozen copies of each operation descriptor, its status and precondition arrays and its conflict table. Capture request options once. Validate the serialized payload against the original schema, check protection headers and reject undeclared keys using the same per-position declaration union as reads. Check status, media type and body before decoding. Validate known fields strictly. Strip unknown fields only at open document positions. A failed read signals drift and prompts a refresh only when removing undeclared keys makes it valid. Validate JSON Schema constraints before projecting the union of declared keys across supported compositions and local references. Recheck the projected document. Recursive SDK projections are unsupported. Require string code and message in errors, validate an optional string request ID and keep details opaque. A typed HTTP error carries status, code, optional request ID and a nullable recovery action. Only a registered conflict can authorize recovery. Keep CSRF material in memory and use a server-issued HttpOnly session cookie. Only authorized adapters access the network.

Creation uses an idempotency key. Updates compare opaque caller revisions for equality. Configuration changes check the expected configuration revision. Submission binds the caller's submission revision, attempt and idempotency key. On conflict use the registered recovery action, such as re-reading and comparing a revision, rebuilding a window or repeating a preview. Never retry a changed payload with the same key. Bind confirmation to the preview hash. Acceptance requires a subsequent read before reporting completion. Only reversible field edits qualify for optimistic display.

## Interaction and loading

The token inventory generates CSS, typed names and a canvas accessor that receives a scoped property reader. Domains, tokens and i18n compile without DOM libraries. The platform exposes cancellation through a DOM-free signal protocol. Host policy follows TypeScript member declarations, with file-specific grants and registered geometry calls. The browser adapter mounts the shell root without exporting an element. Both builds share a Tailwind entry with explicit UI, token, Web and domain sources. Web styles cannot depend on a story. The shared translation catalog supplies the text passed to UI controls. Components expose semantic properties. Business layouts use an exact class list. Overlay content mounts within its theme and density host. Keyboard focus owns the outline, errors own the border, selection owns the background and highlighting owns the overlay. Localized strings come from English and Simplified Chinese catalogs.

Render localized titles for load and failure states. Preserve the open tab on import failure. Offer an explicit reload and avoid inferring a release change from an import rejection.

Only registered literal imports may start deferred capabilities. The shell accesses host globals through the platform browser adapter. Compare the two module views and import edges emitted by the same build. Resolve reviewed package exports independently under production conditions and require exact dependency file membership. The network test expects one GET per resource with its assigned type and startup phase. Its network boundary is the successful configuration response. Configuration decoding is asserted separately. The shell has a 280 KiB gzip JavaScript budget and a 75 KiB CSS budget. Other budgets remain unverified until their routes exist. Keep expensive renderers, editors and Workers outside initial closures. Release inactive resources and bound retained views before expanding workloads.

## Delivery phases

1. Establish the shell, typed contracts, policy gates and delivery checks. Then compare renderer prototypes, keyboard behavior, scheduling accuracy and long sessions. Real integration and tenant tests require backend contract capability.
2. Introduce verified identity, organization switching, projects and core record workflows. Exercise revocation and principal changes against disposable real tenants.
3. Add configurable forms, workflow collaboration, boards and bulk operations.
4. Introduce cross-project planning, timeline and analytics.
5. Expand identity and real-time services, followed by sandboxed extensions, collaborative editing and media review.

Run pairwise Chromium page coverage and all eight overlay combinations on pull requests. Scheduled and candidate checks expand each sample to three engines across the two themes, densities and languages. Human testing covers screen readers, IME composition, Safari and zoom. Publishing requires separate approval.

## Production delivery checks

The preview and gateway share one header policy. Scripts, Workers, styles, fonts, images and connections use the same origin. Runtime configuration uses Zod with JIT disabled. Generated contract validators use static ESM with bundled format helpers. The CSP test serves a generated fixture under the shell policy. Prohibit frames, media, embedding, object loading and base URL changes. Review the independent Permissions-Policy inventory as browsers evolve. Set the cache policy at the server level so child locations inherit all headers. Cache only successful or revalidated hashed assets long term. A missing resource stays uncached. Preserve the upstream error status and valid Error documents up to 64 KiB. Replace invalid or oversized documents with a stable gateway error. TLS termination owns HSTS.

The workspace, type graph and source checks reconcile manifests with lock importers and package entries. The supply inventory compares the entire locked graph with the lock-only SBOM, then excludes the platform-skipped optional packages reported by the installer from both delivered inventories. Include production and development packages. Read license identifiers from the installed package manifests. Publish only the two checked inventory files.

The browser gate checks the event mode, the independent case list, both numbered reports and recorded baseline comparisons for each project, suite and case. Pull requests and branch pushes use the smaller suite. Tags, scheduled and manual runs use the full suite. Only the contract job can read packages. Verify build provenance separately from offline digest checks. The required workflow rejects any unsuccessful prerequisite before invoking repository scripts. Review repository protections independently.
