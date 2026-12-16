# Aster Web — Agent Instructions

Aster is a work-management platform. Roadmap capabilities include the following.

- configurable work item types, fields, and workflows;
- table views up to 100k records;
- Gantt, board, calendar, and metrics views;
- workflow and automation designers;
- collaborative rich text, asset and media review;
- sandboxed plugins;
- multi-organization tenancy.

This repository is the web frontend only. Backend contracts arrive as pinned snapshots from `aster-server`.

The nearest scoped `AGENTS.md` for the files you change applies on top of this one. Explicit user instructions take precedence over both. `CLAUDE.md` only imports this file.

## Ground rules

1. **Design to the correct product capability.** If a backend contract lacks a capability the product needs (totals, group counts, rank addressing, per-row batch patches, a login method, an event stream), stop and report it as a backend defect. Never ship a client-side workaround, degraded mode, or fallback for it.
2. **No compatibility code.** This is a pre-release foundation. Change code directly. Do not add shims, "legacy" branches, feature-detection fallbacks, lenient parsing of unknown server values, or migration paths.
3. **The server is authoritative.** Scheduling, permissions, validation, workflow transitions, and formula results are decided by the server. The client renders, previews, and submits.
4. **Gates over memory.** The table defines the automated checks. Reviewers enforce the remaining invariants.

## Layout and dependency direction

Read [the architecture](docs/architecture.md). The web composition root injects capabilities. Domains never import each other. The matrix lives in `tooling/deps/`. Only identity has a session boundary today. Add product packages together with their implementations.

## Commands

Use Node from `.nvmrc` with Corepack and `pnpm install --frozen-lockfile`. Start the local shell with `pnpm run dev`. For low-memory machines set NODE_OPTIONS to cap the heap and OXLINT_THREADS for lint. Run the same targets via `pnpm exec vitest run --maxWorkers=<count>` and `pnpm exec turbo run build --filter=<app> --concurrency=<count>`. Limit Playwright with --workers and install children with --child-concurrency. Run heavy jobs individually. Stop local servers after use. Do not retry memory failures unattended.

## Enforced by tools

Run from the repository root. Build Web before chunk and browser checks. Build Storybook before the pseudo-locale check. See README for browser setup. Pass the verified artifact directory to real validation, generation, drift and the local aggregate as described in [the contract rules](contracts/AGENTS.md). Missing input blocks these commands. Only CI can provide trusted job and shard evidence. Never silence diagnostics or add suppressions.

| Checks and fixture coverage                                                                                             | Commands                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Importer set, catalog specifiers, extra React and old lock                                                              | `pnpm run check:workspace`                                                                           |
| Missing root project, strict options and platform declaration invalidation in an isolated identity build                | `pnpm run typecheck`, `pnpm run test:build-graph`                                                    |
| Effective Oxlint configuration and positive and negative diagnostics for the additional rules                           | `pnpm run lint`                                                                                      |
| Resolved edges, cycles, DOM member declarations, native JSX aliases and tested loader, Worker and suppression syntax    | `pnpm run test:guards`, `pnpm run check:arch`                                                        |
| Byte drift in generated CSS and TypeScript                                                                              | `pnpm run tokens:check`                                                                              |
| Layout receivers, static classes and spreads, registered literal geometry calls and tested Tailwind conflicts           | `pnpm run test:ui-policy`, `pnpm run check:ui-policy`                                                |
| Entry HTML styles, linked utilities across themes, densities and sampled states, and a removed token source             | `pnpm run check:css`                                                                                 |
| Matching keys, JSX hints and Chromium pseudo-locale for registered routes and indexed stories                           | `pnpm run check:i18n`                                                                                |
| Fixture digest chain, callback registration, security names, controlled GET, change acknowledgements and SDK bytes      | `pnpm run test:contract-fixtures`, `pnpm run check:contract-real`, `pnpm run check:sdk-drift`        |
| Two module lists from one build, production export closure, gzip limits, request phases and Worker probes               | `pnpm run build`, `pnpm run check:chunks`, `pnpm run test:lazy-network`                              |
| ResourceOwner disposal order, failed cleanup and late run commits                                                       | `pnpm run test:lifecycle`                                                                            |
| Link validation, startup rejection, route exit, load and render recovery                                                | `pnpm run test:shell`, `pnpm run test:e2e:shell`                                                     |
| Registry and request snapshots, typed errors, renewal, masking and retired client cache writes                          | `pnpm run test:transport`, `pnpm run test:session`                                                   |
| Input error transitions and scoped dialog opening, dismissal and focus                                                  | `pnpm run test:unit`, `pnpm run build:storybook`, `pnpm run test:components`, `pnpm run test:visual` |
| Build policy, release age, audit threshold and missing license or SBOM entries                                          | `pnpm run check:supply-chain`                                                                        |
| Forwarding directive, proxy error shape, HTTP probe deadlines and reviewed permission directives                        | `pnpm run image:build`, `pnpm run test:image`                                                        |
| Triggers, permissions, pins, workspace scripts, Turbo dry runs, hook setting, simulated statuses and screenshot records | `pnpm run test:ci-policy`, `pnpm run ci:required`                                                    |

Additional repository checks use the configured Prettier and Knip scopes. Run `pnpm run format:check` and `pnpm run check:unused`.

## Invariants (reviewers enforce; gates may follow)

These requirements also apply to future capabilities. Review all indirect user-facing strings, icon imports and cross-package API changes manually.

### Verification boundaries

- Confirm package grants, release provenance, complete contract semantics and real service behavior independently. Fixture success cannot authorize an official input. Review registry choices and every change acknowledgement with the publisher.
- Host checks rely on declarations visible to TypeScript. Review erased types, forwarded refs, indirect visual writes and geometry beyond registered calls. Review computed capabilities, indirect dependencies, visual semantics, token values after scope changes and unrecognized syntax. Static checks cover the supported forms in their fixtures.
- Require the isolated two-configuration container run, actual non-root identity, cache and security headers and gateway behavior. Confirm the repository protection settings and independent approvals separately.
- Require reviewed baselines per browser and operating system. A local comparison covers only the selected cells. Confirm accessibility and real tenant behavior separately.

### Server state and caching

- TanStack Query owns server state. Create one `QueryClient` per login. Every key starts with the platform scope `[tenantId, memberId, sessionEpoch, …]`, built by domain key factories.
- There is no global entity store. Cross-view consistency comes from events and writes. Use targeted invalidation or patches through the record → query index in `platform`.
- Zustand holds short-lived UI state inside one workspace: selection, panels, drafts. Never put server payloads in Zustand, and never call APIs from stores.
- The URL holds only whitelisted, shareable state: location, shareable filters and sorts, open record. Never put tickets, drafts, range tokens, snapshot ids, or sensitive filters in URLs or telemetry.
- Events from the SSE stream patch or invalidate Query caches. Deduplicate by event id and resume with the server-issued cursor. Revisions are opaque, so compare them for equality only and never order them.

### Writes

- Keep requests closed. Validate known response, error and event fields strictly. Reject additional fields as typed contract drift at effectively closed document positions. Strip unknown fields at open positions. Keep map keys and validate their values against the declared schema.

- Each `operationId` declares its preconditions in the contract registry: revision, config revision, submission revision + attempt, or idempotency key. Send exactly those.
- Route 409 responses by error code:
  - `stale_revision`: re-read and diff;
  - `stale_query_cursor`: rebuild the window;
  - `stale_*_preview`: re-preview and re-confirm;
  - `idempotency_conflict`: never retry the key with a new payload.
- A 202 means accepted. Re-read before showing completion.
- Optimistic updates are allowed only for plain field edits, and need snapshot, rollback, and settle-invalidation. Never apply them optimistically to create, delete, approve, transition, permission, automation publish, or scheduling.
- Preview/apply flows bind the confirmation to the preview hash. Batch writes are atomic: any conflict means zero rows written.
- Put follow-ups (toasts, navigation) in `useMutation` callbacks or `mutateAsync().then(...)`, not in per-call `mutate(vars, { onSuccess })`. The latter is skipped once the caller unmounts. Retiring a client protects its managed caches. Late mutation success callbacks can still run. Before the first business write, guard navigation, notifications and other effects by owner or session generation.

### Session and tenancy

- The session is an HttpOnly `__Host-` cookie. The CSRF token lives in memory only.
- Switching principal must bump the session epoch, abort in-flight requests, drop caches and drafts, and reject late responses.
- `can(action, resource)` only hides or shows UI. The server always decides.
- Revocation masks visible data immediately, before any refetch.

### Rendering and performance

- `grid` and `timeline` take rows, columns, dates, and callbacks only. No session, no generated DTOs, no per-cell store subscriptions.
- Run in Workers: ELK layout, Gantt edge routing, paste parsing, import preview, upload chunking. Every Worker call is cancellable.
- Long sessions must stay flat. Use bounded caches and window eviction. Release canvases, Workers, and Yjs documents on unmount.
- React Compiler: use `useWatch`, never `watch()`. Components that call `useReactTable`/`useVirtualizer` must be verified in production builds. Do not assume manual memoization is never needed.

### Resource lifecycle

- Every heavy resource has one owner: the login session, a route instance, or an editor instance. A deactivated route stops subscriptions and rendering immediately. Hiding DOM is not unloading.
- Initial limits (tune with measurements, never remove):

  | Resource       | Limit                                                             |
  | -------------- | ----------------------------------------------------------------- |
  | `gcTime`       | metadata 10 min, details 2 min, data windows 30 s, previews 0     |
  | Data windows   | 12 blocks per view, at most 3 hot views, 32 MiB of estimated data |
  | Shared Workers | scale to zero after 30 s idle                                     |
  | Yjs documents  | reference-counted                                                 |

- On exit, stop rAF loops, timers, and observers. Destroy charts and stages, release bitmaps and object URLs, close MessagePorts, and unbind window indexes.

### Cross-view consistency

- `platform` keeps a bounded record → cached-projection index plus a query-dependency → result-set index. It stores keys, dependencies, and positions only, never a second entity store. A record-id lookup alone misses records that newly match a filter, and it misses counts and aggregates.
- Local write receipts, SSE events, refocus, and reconnect reconciliation all enter one change dispatcher:
  - ordinary changes coalesce in a 50 ms window, with each active key refetched at most once per batch;
  - revocation and identity loss bypass the window: mask first, bump the epoch, then cancel and drop.
- Never iterate the whole QueryCache per event.

### Workers

- Workers use a versioned discriminated-union protocol. Every message carries `protocolVersion`, `jobId`, `scopeEpoch`, `viewGeneration`, `inputVersion`, `priority`, and `deadline`.
- Run at most 2 parallel jobs (1 on low-end devices). The queue is bounded, and newer jobs replace stale ones.
- `AbortSignal` maps to a cancel message. The receiver drops results from stale generations even when no cancel arrived. Transfer `ArrayBuffer`s instead of copying them.

### Configuration and capabilities

- Compile configuration once per (tenant, project, type, config revision, context, column projection) into immutable column descriptors. Never execute configuration as JS.
- Merge capabilities per block as row defaults plus sparse exceptions. Distinguish "not loaded", "not disclosed", and "authorized empty". Until a capability is known, nothing can be read, copied, or edited.
- A config publish or permission change invalidates affected columns, capabilities, and previews before the next consistent window is published.

### Build and CI

- TS project references: one per domain, base package, and service SDK, split by environment (web, Storybook, Node, Worker). Never use path aliases into another package's `src`.
- Turbo cache correctness beats hit rate. Inputs include the contract digest, tokens, translations, Tailwind sources, and Worker entries. Real-contract checks, networked E2E, and performance runs never use cached results.
- The test matrix is tiered:
  - each PR runs the four pairwise Chromium combinations, plus the full 8 Chromium cells for grid and overlay stories;
  - nightly and release candidates run all 24 cells (2 themes × 2 densities × 2 languages × 3 engines).
- Merging to `master` never publishes an image until humans re-enable release.

### UI

- Domain code composes `@aster/ui` components and layout primitives. Visual styling comes only from `ui` variants. See `packages/ui/AGENTS.md`.
- Every drag interaction has a keyboard or menu equivalent. Target WCAG 2.2 AA.
- Use a toast only for a result the user cannot see where they acted. Show persistent errors inline.

### Tests

- Test behavior through roles and visible text with `user-event`. No existence-only or snapshot-only tests, no sleeps. Use fake timers or condition-based waits.
- When adding a gate rule, include a passing fixture and a failing fixture.

## Boundaries

**Always**

- Run the relevant checks for the packages you changed before handing off.
- Update the owning contract doc in the same change.
- Keep each PR single-purpose.

**Ask first**

- Adding or upgrading a dependency. New dependencies also go into the pnpm catalog and the entry allowlist.
- Adding a gate exception.
- Changing the dependency matrix or a package's public API.
- Updating a contract snapshot.
- Deleting files.
- Running heavy whole-repo jobs locally.

**Never**

- Hand-edit generated files (`packages/api-*/src/generated`) or contract snapshots.
- Bypass a gate (`--no-verify`, unregistered suppressions).
- Add compatibility, fallback, or client-side workaround code for backend gaps.
- Commit secrets or `.env` files.
- Push to `master`, force-push shared branches, or merge PRs. Humans merge.
- Put personal data, internal hosts, credentials, or internal review notes in code, commits, PRs, or comments.

## Code style (only where we differ from defaults)

- Named exports, functional components, `type` over `interface`, string-literal unions over `enum`. No `any` or `as any`.
- Use `import type` for types. Import from package public subpaths, never across-package barrels.
- Reuse existing helpers before writing new ones. Reimplementing a utility is the most common agent defect.
- Comments explain _why_ in three lines or fewer. No links in comments.
- Code, comments, and commit messages are in English. User-facing text goes through i18n keys (zh-CN, en).

## Scoped instructions

- `packages/ui/AGENTS.md`: design system contract
- `contracts/AGENTS.md`: snapshots, generation, operation registry
- `domains/AGENTS.md`: domain module shape and data rules
- `tooling/AGENTS.md`: writing and changing gates
