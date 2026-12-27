# domains/ — business modules

## Current implementation

Compile domains with the ES library only. Pass `ResourceOwner.signal` to adapters. The platform type `CancellationSignal` exposes the aborted flag and abort listeners without DOM types. Use UI components for interaction.

- `identity` is the session boundary. It imports platform and accepts an optional session adapter through its constructor. The shell passes one that reads the session of the public API. It also owns the [sign-in and invitation pages](../docs/entry.md), which take their requests as callbacks.
- `inbox` is [the page of the messages](../docs/inbox.md) and the number of unread ones for the rail. The shell passes the calls, the names of projects and spaces, and the drawer of an item.
- `metrics` owns [project metric boards](../docs/metrics.md). The shell supplies the workspace, member names, filter labels, addresses, calls and work item drawer.
- `organization` holds [organization settings](../docs/organization.md). Each section accepts its own calls from the shell and loads only when opened.
- `search` is [the search over everything](../docs/search.md). The shell passes the calls, the names of projects and the addresses, and it reports which items are opened.
- `spaces` holds the pages and the sidebar of [spaces and projects](../docs/app-shell.md). Its `data/` reads through `useAnswer` of the platform, which keeps answers for the current session only. The shell passes the calls and the addresses.
- `work-items` is the [work item page](../docs/work-items.md). It takes all data and callbacks through one `source` prop and has no `data/` layer. The shell does not use it yet.

## Target shape under src/

```text
domains/<name>/
  index.ts      public entry: routes, injected capabilities (e.g. openRecord)
  data/         queries, mutations, key factory, cache policies
  model/        pure domain view logic, no React
  routes/       route components and loaders
  components/   feature components (compose @aster/ui + layout primitives)
  views/        components that draw with grid, timeline or board
```

Add subdirectories as they acquire responsibilities.

## Requirements for new domain code

- **Boundaries.** Domains never import each other. Cross-domain collaboration goes through narrow capabilities that the shell injects, such as `openRecord(recordRef)` or `pickMembers(scope)`.
- **Data.**
  - Components use domain hooks from `data/` and never call API operations directly.
  - Query keys come from the domain key factory, which prefixes the platform scope.
  - Cache effects that every caller of a mutation needs (invalidation, cache writes) live in the mutation's policy. Call sites only add user-driven refreshes. Retiring a client does not prevent late mutation callbacks. Guard their side effects by owner or session epoch before adding the first business write.
- **Loaders.** Route loaders prefetch through TanStack Query, and components subscribe to the same query. Validate search params at the route with a schema. Only whitelisted keys may appear in the URL.
- **Forms.**
  - Use React Hook Form + Zod, with `useWatch`.
  - Conditional requirements, defaults, and layout come from the server's form projection.
  - Everything about one kind of field (icon, display, validation, editors, table column, filters) is one file in `domains/work-items/src/fields/`, and `kindOf` is the only switch over the kinds. Ask the kind; never tell the kinds apart elsewhere. When a second domain needs fields, the folder becomes a package.
- **Styling.** Domains write no visual styles. Layout classes are allowed on layout primitives and approved native containers (div, main, section, nav, header, footer and aside), and only from the whitelist (see `packages/ui/AGENTS.md`).
- **Heavy features.** Load grid canvas, timeline, charts, flow designers, editors, and media through deferred route or interaction entries, never through static imports. Only files in `views/` may import `@aster/grid`, `@aster/timeline` and `@aster/board`, apart from their types. Load each view with `import()` from a file that is registered in `loaders` in `tooling/deps/policy.mjs`.
