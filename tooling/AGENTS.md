# tooling/ — gates, generators, budgets

## Current coverage

Only native tables may take the additional `grid` and `treegrid` roles under the Oxlint rule so the APG keyboard model can retain native row and cell semantics.

See the root command table for tested examples. Application source checks combine workspace entries, source enumeration and the resolved dependency graph. Tool scripts receive separate syntax and import checks. The suppression scan recognizes specified lint, TypeScript and Vite comments. Review all other bypasses manually. See the README for browser setup.

Use the shared scope, property key and TypeScript expression helpers in `conflicts/scope.mjs`. Source fixture tables under `tooling/fixtures` pair legal and illegal snippets with expected diagnostics. Each source case key combines a rule ID, a space and a valid snippet. Its value supplies one or more mutations. A caret marks each expected start column. Structural tables use a valid control in their harness. Unbound values, native JSX attributes and bulk write targets require explicit authorization. TypeScript resolves DOM members by their declarations, including mapped properties and direct or spread JSX attributes on viable branches of the contextual union. UI may hold refs and call registered members. Registered host adapters have file-specific permissions. Geometry checks admit the registered direct numeric setter form. Review new host adapters, erased types and indirect capability flow manually. Review every change to the workflow command inventory, script implementations and workflow permissions independently. Static checks cannot establish remote job results, third-party behavior or service worker activity.

Review assignment destructuring of DOM values separately from declarations and direct member accesses. Grid and timeline may name HTMLElement and HTMLDivElement as types for refs. UI alone may use pointer capture. Native tabIndex (0 or -1), keyboard and pointer handlers belong in UI parts. Use the registered geometry file for each write. A direct setter looks like this when the registry specifies 8 to 4096 px.

```ts
function px(value: number, min: number, max: number): string {
  const v = Math.max(min, Math.min(max, value))
  return `${String(v)}px`
}
element.style.setProperty('--column-width', px(value, 8, 4096))
```

JSX union branch pruning matches literal discriminant values rather than excess-property absence; use an explicit literal discriminant when mixing custom and DOM-typed union branches.

Match handlers, receivers and link targets by direct reference to the same binding. Resolve a spread through a constant only for a plain identifier. Keep the board list tab stop tied to the active list and the picker outline exception tied to the popup branch. Wheel cleanup must remove the listener directly. Log cleanup must delete the callback and unobserve the same element.

Check the union of source-required utilities and recognized linked CSS utilities against computed style references. Exclude the approved inline preview templates and Storybook's own `sb-*` classes in the preview.

Linked CSS discovery covers top-level, `@layer`, `@media (hover: hover)`, and `@supports (color: color-mix(...))` utility selectors for single classes, `data-*` / `aria-*` state attributes, `before:` / `after:` / `placeholder:` pseudo-elements, `has-*` / `peer-*` / `group-*` relational variants, `peer`/`group` markers, and child-combinator `space-*` utilities; the computed probes exercise the registered `md` and `lg` media rules one pixel below and at each boundary. Pair conditional `block` utilities with `hidden` so a missing declaration cannot inherit the default display of a div. Review other media and selector forms separately.

The round-action check recognizes direct action imports and the subject of each CSS selector. Static aliases assigned from an imported Button and nested `&` states remain manual review cases. The Lucide import restriction covers product source, including Storybook stories and preview. Tests, build scripts and configs are outside its intended coverage. Only `packages/ui/src/icons.tsx` imports Lucide. Only `packages/ui/src/foundations.tsx` imports the generated token reference.

Oxlint compares the applied configuration with `tests/lint/effective.json`. The paired inputs live in `tests/lint/pairs.json`. Type-dependent additions target TypeScript projects. The pseudo-locale check in `tests/i18n/pseudo.mjs` uses the built story index and the route inventory. It checks rendered DOM and accessible text at sampled Chromium states, including the anonymous protected page and dialog. Canvas pixels and untriggered interactions need separate tests. Review additional states, interaction paths and assistive technology behavior independently.

Only the Base UI Avatar fallback leaf in `packages/ui/src/avatar.tsx` may mark its derived initial with `translate="no"`. The static check includes Storybook and resolves imported React factories. The pseudo-locale check excludes only the leaf's own text node and matching accessibility fragments. Attributes, names and referenced content remain checked. Chromium supplies the computed accessible name for active descendants. Review hidden form values separately.

The pseudo-locale check skips an InlineTextBox fragment ending in `…` only when the preceding text is a prefix of its StaticText parent's name, which remains checked in full.

Paint checks follow direct constants and simple fields at known paint consumers. Review nested fields such as `x.fg.active` and destructured constants such as `const {c} = {c: '#ff0000'}` flowing into `fill={c}` manually. A property named `color` can carry an option hue. CSS states need a selector target and an activation driver in the condition table before use. Test each supported combination with all conditions active and with each prerequisite removed in turn.

Three additional cases require manual review.

- Factory detection resolves local constants. An exported namespace alias such as `export const R = React` can hide `R.createElement('span', {translate:'no'}, 'Save')` from this check. Pseudo-locale still checks sampled unmarked spans.
- The Dialog motion probe exercises the scaling popup. Removing only the backdrop transition can pass both that probe and the final opacity assertion.
- Web and Storybook share `tooling/vite-compiler.ts` with `panicThreshold: 'all_errors'` so any skipped component or hook fails the build, while `check:chunks` verifies `react/compiler-runtime` in the production bundle. Review compiled interactions and the 40 production comparisons per engine separately.

Check each workspace script table. The gate checks the root turbo.json and dry-run task IDs, commands and dependencies. Review package-level cache overrides separately. The policy does not prove what a command does internally. Verify dependencies and source changes separately.

Catalog membership and license inventory alone do not grant import approval.

## Requirements when writing a gate

These are authoring requirements. The command table lists the cases currently tested.

Provide all of the following for each rule.

- a stable id (e.g. `UI-POLICY-003`);
- a message that says how to fix the violation;
- at least one passing fixture and one failing fixture in the owning suite, either inline or under its fixture directory.

Run fixtures alongside real scans. Assert the rule ID and source location for each invalid source example.

Design gates to fail closed. Treat each of the following as a failure.

- zero files scanned;
- a missing or unparsable config;
- a plugin that does not load;
- an unresolved entry point;
- a failing fixture that is not rejected.

## Exceptions

Suppression comments are forbidden. A future exception mechanism requires human review, ownership, reasons, stable identifiers and detection of stale exceptions.

## Changing the dependency matrix or allowlists

- Edit `tooling/deps/`.
- Add a passing fixture for each newly allowed edge and keep the existing failing fixtures.
- Explain the edge in the PR. These changes always require human approval.
