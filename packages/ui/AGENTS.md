# @aster/ui — design system contract

This package owns the visual language and interaction primitives. Domains consume it and never restyle it.

## Current implementation

The owned controls are local Base UI wrappers. No shadcn registry templates have been imported. The shared translation catalog supplies text through props, including the dialog close label. Scope provides an internal portal container ref. A ref does not grant access to DOM members. The TypeScript check allows `HTMLOrSVGElement.focus` in UI and checks declared DOM members, including mapped properties, against the adapter grants in `tooling/conflicts/host.mjs`. Only the entries in `tooling/check-ui-policy/geometry.json` may write numeric CSS variables through `element.style.setProperty` with a checked literal and unit. Review erased types and third-party internals separately. Input uses `aria-invalid`, Button uses `data-disabled` and keyboard focus uses the focus-visible selector. The current surface and veil tokens support this initial set. The local `cn` uses clsx and the default Tailwind merge configuration.

## Package boundary

- Do not import from `apps/*`, `domains/*`, `platform`, `api-*`, or `transport`. No routing, session, data fetching, or business types.
- User-facing text comes in through props.
- Keep related primitives together and maintain the catalog story and browser tests with their public contract.

## Target sources for future primitives

- Base: shadcn/ui **Base UI** variant. For future registry imports, use a pinned CLI and approved source. Then:
  - record the CLI version, base, style, and source commit or content digest in the PR;
  - rewrite imports to `@aster/ui/cn`;
  - remove unused dependencies;
  - review recursive dependencies, global CSS, and lockfile diffs.

  Never re-run the CLI over a customized file without reviewing the diff. Builds never call the registry or MCP. Committed source is the build input.

- **Future exceptions requiring approval** (each limited to its own entry):

  | Entry                   | Package                                             |
  | ----------------------- | --------------------------------------------------- |
  | `ui/date`               | `react-aria-components` + `@internationalized/date` |
  | `ui/tree`               | `react-aria-components` Tree                        |
  | `ui/split-pane`         | `react-resizable-panels`                            |
  | Virtual candidate lists | `@tanstack/react-virtual`                           |

- **Not allowed:** `cmdk`, `sonner`, `vaul`, `next-themes`, any `@radix-ui/*`, `react-day-picker`, `recharts`. Use Base UI Dialog for the command palette, Base UI Toast, and Base UI Drawer.

## Styling requirements for new controls

- Tokens are defined once in `packages/tokens`. They generate the Tailwind v4 `@theme` (as CSS variables), typed token names, and a canvas reader. Use `@theme inline` for aliases that resolve in nested scopes.
- Introduce these semantic layers before adding nested surface variants. Avoid raw palette values.
  - surfaces: `canvas` (once, at the root), `surface-1/2` (siblings), `layer-1..3` (stacked inside a surface), `overlay`;
  - text roles;
  - border roles;
  - status colors.
- **State styling** uses the real Base UI attributes (`data-open`, `data-highlighted`, `data-selected`, `data-disabled`, `data-invalid`). Do not mirror primitive state into React just to add classes. Each orthogonal state owns one visual channel:

  | State         | Channel    |
  | ------------- | ---------- |
  | Selected      | Background |
  | Highlighted   | Overlay    |
  | Invalid       | Border     |
  | Focus-visible | Outline    |

  Express mutually exclusive states as cva compound variants.

- **Density and theme scopes:** `data-density` and `data-theme` on a scope element switch CSS variables such as `--row-h`. Floating surfaces portal into the current scope's internal host, never into bare `body`. Virtual lists measure their own scope and re-measure on density or font change, keeping the focus anchor.
- Variants are defined with cva inside this package only. There is exactly one `cn` (pinned clsx + tailwind-merge).

Add and test custom conflict groups when custom utilities require them.

## Public API rules

- Domain-facing components expose semantic props only: `variant`, `size`, `tone`, `density`, slot content. They accept no `className`, `style`, `classNames`, slot styles, or unchecked prop spreads. Styling hooks stay package-private.
- Layout primitives (`Stack`, `Inline`, `Grid`, `Box`) and the approved native layout containers in the policy can receive whitelisted layout classes in domain code.
- Every drag-based primitive ships its keyboard and menu path. A visible focus indicator stays on the final focusable element.
- When a public part, prop, or export changes, update its types, the public contract, the story, and the tests in the same change.

## Icons

- When added, icons must be exported only from `@aster/ui/icons`, which wraps lucide. Domains never import `lucide-react` directly.
