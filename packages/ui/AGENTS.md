# @aster/ui — design system

This package owns the visual language and interaction primitives. Domains consume it and never restyle it.

## Current implementation

The owned controls are local Base UI wrappers. No shadcn registry templates have been imported. The shared translation catalog supplies text through props, including the dialog close label. Scope provides an internal portal container ref. A ref does not grant access to DOM members. The TypeScript check allows `HTMLOrSVGElement.focus` and the three `Element` pointer capture methods in UI and checks declared DOM members, including mapped properties, against the adapter grants in `tooling/conflicts/host.mjs`. Only the entries in `tooling/check-ui-policy/geometry.json` may write numeric CSS variables through `element.style.setProperty` with the local clamping `px(value, min, max)` helper and literal registered bounds. Review erased types and third-party internals separately. Input uses `aria-invalid`, Button uses `data-disabled` and keyboard focus uses the focus-visible selector. The local `cn` extends Tailwind Merge for the named type, motion, shape, control and layer scales.

## Package boundary

- Do not import from `apps/*`, `domains/*`, `platform`, or `transport`. No routing, session, data fetching, or business types.
- User-facing text comes in through props.
- Keep related primitives together and maintain the catalog story and browser tests with their public API.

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
  | Virtual candidate lists | `@tanstack/virtual-core`                            |

- **Not allowed:** `cmdk`, `sonner`, `vaul`, `next-themes`, any `@radix-ui/*`, `react-day-picker`, `recharts`. Use Base UI Dialog for the command palette, Base UI Toast, and Base UI Drawer.

## Styling requirements for new controls

- Follow [the design system](../../docs/design-system.md) and [generated values](../../docs/design-tokens.md). DTCG primitive ramps are private. Semantic tokens resolve per theme. Component tokens belong to their controls, table or shell. The generator emits Tailwind v4 inline aliases, typed names and a scoped canvas reader.
- Use `background` for the work area, `card` for blocks and `popover` with `scrim` for dialogs. Pair fills with their foreground. Use `muted-foreground` for secondary text, `input` for field boundaries, `ring` for focus and `destructive-text` for errors.
- Choose `h-control-*` by context. Use named steps for text, radii, elevation, motion and layers. Reserve `rounded-full` for the shapes listed in the design system. Buttons and links use `rounded-sm`.
- **State styling** uses the real Base UI attributes (`data-open`, `data-highlighted`, `data-selected`, `data-disabled`, `data-invalid`). Do not mirror primitive state into React just to add classes. Each orthogonal state owns one visual channel:

  | State         | Channel    |
  | ------------- | ---------- |
  | Selected      | Background |
  | Highlighted   | Overlay    |
  | Invalid       | Border     |
  | Focus-visible | Outline    |

  Express mutually exclusive states as cva compound variants.

- **Density and theme scopes:** The target shell resolves the system preference on `html`. The demo starts light and switches locally. Today `--row-h` (including the brand mark) and the timeline row metrics (`--timeline-bar-h`, `--timeline-bar-gap`, `--timeline-lane-pad`) follow density. Named button and input heights stay fixed. `data-density` and `data-theme` on a scope element switch CSS variables such as `--row-h`. Floating surfaces portal into the current scope's internal host, never into bare `body`. Virtual lists measure their own scope and re-measure on density or font change, keeping the focus anchor.
- Variants are defined with cva inside this package only. There is exactly one `cn` (pinned clsx + tailwind-merge).

Add and test custom conflict groups when custom utilities require them.

## Public API rules

- Domain-facing components expose semantic props only: `variant`, `size`, `tone`, `density`, slot content. They accept no `className`, `style`, `classNames`, slot styles, or unchecked prop spreads. Styling hooks stay package-private.
- Layout primitives (`Stack`, `Inline`, `Grid`, `Box`) and the approved native layout containers in the policy can receive whitelisted layout classes in domain code.
- Every drag-based primitive ships its keyboard and menu path. A visible focus indicator stays on the final focusable element.
- When a public part, prop, or export changes, update its types, the API documentation, the story, and the tests in the same change.

## Icons

- Import curated glyphs by name from `@aster/ui/icons`. Only this entry imports Lucide. Sizes are `xs`, `sm`, `md` (default) and `lg`. Supply a translated `aria-label` for a meaningful image. Decorative glyphs are hidden.
- `SpaceIcon` shows the symbol of a space. Pass one of the glyph names.
- `TypeIcon` from `@aster/ui` maps a work item `type` to its glyph and fill. Its sizes are `sm`, `md` (default) and `lg`. It accepts the same optional label.
- Only `packages/ui/src/foundations.tsx` imports `@aster/tokens/reference` for gallery labels and resolved swatch values. Storybook alone consumes `@aster/ui/foundations` to show the scales and icon inventory.
