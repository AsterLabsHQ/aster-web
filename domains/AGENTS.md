# domains/ — business modules

## Current implementation

Compile domains with the ES library only. Pass `ResourceOwner.signal` to adapters. The platform type `CancellationSignal` exposes the aborted flag and abort listeners without DOM types. Use UI components for interaction.

Only the identity session boundary is present. It imports platform and accepts an optional session adapter through its constructor. The production shell has no adapter and cannot authenticate a principal.

## Target shape under src/

```text
domains/<name>/
  index.ts      public entry: routes, injected capabilities (e.g. openRecord)
  data/         queries, mutations, key factory, cache policies (the only place that imports @aster/api-*)
  model/        pure domain view logic, no React
  routes/       route components and loaders
  components/   feature components (compose @aster/ui + layout primitives)
  i18n/         domain message catalog (zh-CN, en)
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
  - Field rendering, editing, and validation go through the `packages/fields` registry, never per-domain switch statements over field kinds.
- **Styling.** Domains write no visual styles. Layout classes are allowed on layout primitives and approved native containers (div, main, section, nav, header, footer and aside), and only from the whitelist (see `packages/ui/AGENTS.md`).
- **Heavy features.** Load grid canvas, timeline, charts, flow designers, editors, and media through `lazy()` route or interaction entries, never through static imports.
