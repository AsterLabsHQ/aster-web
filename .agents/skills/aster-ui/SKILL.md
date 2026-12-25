---
name: aster-ui
description: Use for any user-interface work in aster-web, including pages, @aster/ui components, styles, design tokens, icons, Storybook stories and visual baselines. It applies the Aster design system in docs/design-system.md.
---

# Aster UI

Use this skill to build or change anything a user sees in aster-web.

## Read first

1. [docs/design-system.md](../../../docs/design-system.md): the token tiers, roles, type steps, sizes, icons, shell and patterns.
2. [docs/design-tokens.md](../../../docs/design-tokens.md): the current values and contrast ratios. It is generated, so never edit it.
3. `packages/ui/AGENTS.md`: package boundaries, variants and state styling.

## Decide where the code goes

- **A visual primitive or reusable pattern** goes in `@aster/ui`. Examples: tag, avatar, type icon, table cell renderer, drawer and node graph. Give it semantic props, a story, and component and visual tests.
- **A screen or domain view** goes in its domain. Compose `@aster/ui` components and layout primitives. Domain code may add layout utilities on layout elements only. The UI policy gate rejects anything else.
- If a screen needs a look that no `ui` variant provides, add the variant to `ui` first, then use it.
- Use `Input` for one line and `Textarea` for longer text. `Select` is for short lists, `SearchSelect` for fields, options and people. Put fields of a work item into a `FieldList`. Use `Block` for a titled section and `EmptyState` when there is nothing to show.
- Use `Switch` for a setting that applies at once, `Checkbox` for a choice that is saved with a form, `RadioGroup` for two to five choices that people compare, and `Breadcrumb` for a path.
- Filter, sort, group and search of a list, table, Gantt chart or board come from `ViewToolbar` in `@aster/view-query`. Read `docs/view-query.md` first. Do not build another filter row. Use `ReorderList` wherever people order rows by hand, and `SearchField` for a search outside the toolbar.
- Cards in columns come from `Board` in `@aster/board`. Read `docs/board.md` first. A card has no buttons of its own: the detail drawer edits.
- Items on days come from `Calendar` in `@aster/calendar`. Read `docs/calendar.md` first. The Gantt chart is for plans and dependencies.
- Use `NodeFlow` from `@aster/node-flow` for one item's workflow. Put actions in `NodeCard` and confirmations in `NodeOwners`. See `docs/node-flow.md`.
- Use `AgentRunPanel` with `AgentPlan`, `AgentQuestion` and `AgentLog` for one run of an agent. See `docs/agent-run.md`.
- Use `ActivityFeed` for a work item's comments, changes and change groups at the end of a drawer. See `docs/activity.md`.
- Show text that people or agents wrote with `MarkdownText` from `@aster/markdown`. Read `docs/markdown.md` first. Never turn such text into HTML, and do not import a Markdown library anywhere else.
- Let people write a comment with `CommentComposer` from `@aster/editor`. Read `docs/editor.md` first. Keep the draft with its item, pass the id of the item as `key`, and do not import Tiptap anywhere else.
- Use `ConfirmDialog` before an action that a person cannot take back. Its title is a question, its button the verb of the action.
- Use `DetailDrawer` from `@aster/ui` for work item details beside a list. Pass the list's `focusRef` as `returnFocus`. See `docs/detail-drawer.md`.
- Use `AppShell`, `AppRail`, `Sidebar`, `SpaceSwitcher` and `PageHeader` for the frame around a page. Its entries are links with a real address. See `docs/app-shell.md`.
- The result of an action that its own place does not show goes through `useToast`. Read "Toasts" in `docs/design-system.md` before you add one.

## Build inside `@aster/ui`

1. **Use semantic utilities chosen by meaning.** Examples: `bg-card`, `text-muted-foreground`, `border-input`, `bg-destructive-subtle text-destructive-text`, `text-body`, `rounded-md`, `shadow-overlay`. Do not pick a role because its value matches a mock. If no role fits, stop and propose one in the design system document.
2. **Stay on the scales.** No hex or rgb values, no arbitrary values (`[...]`), no inline styles, no numeric z-index or duration utilities. Tailwind's default palette and size scales are removed and will not compile.
3. **Use the size tokens.**
   - Controls use `h-control-*`.
   - Rows use `--row-h`, so both densities work.
   - Shell regions use the sizes in the design system: rail 60, sidebar 224, header 52, drawer 580.
4. **Express variants with `cva`.** Style states through data attributes:
   - selected changes the background;
   - highlighted uses the hover fill;
   - invalid changes the border;
   - focus-visible uses `ring`.
5. **Icons:**
   - Import glyphs from `@aster/ui/icons` by Lucide glyph name, with sizes `xs`, `sm`, `md` or `lg`.
   - If a glyph is missing, add it to the curated set and the icon gallery story in the same change.
   - A domain meaning maps to a glyph inside the component that owns it, such as `TypeIcon`.
6. **Option values:** show them with the option tag and the hue key from configuration. Never derive a color from the text.
7. **People and agents:** show people with the person avatar and agents with the agent avatar. Never show an agent with a person tint.
8. **Strings:** every string is an i18n key in both zh-CN and en. Long English labels must still fit. Truncate with an ellipsis, and never wrap table cells.
9. **Accessibility:** every drag has a keyboard path and a menu path. Icon-only buttons have an `aria-label`.
   - Follow one named APG pattern per widget.
   - Reveal the active item on focus entry and on selection.
   - Size pointer targets at least 24 × 24 px, independently of what is painted.
10. **Sizes are measured, not guessed.**
    - Put layout sizes in tokens and read them in CSS.
    - TypeScript reads sizes from probes; it never holds pixel constants.
    - Content scrolls natively; sticky regions use `overflow-x: clip` wrappers.
    - See the rendering rules in the root `AGENTS.md`.
11. **Narrow space.** Primary text keeps its room first, and metadata drops in a documented order. Full values stay reachable without adding tab stops.

## Verify

Run the checks that cover your change. The full table is in the root `AGENTS.md`.

| Area                               | Commands                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Tokens                             | `pnpm run tokens:check` (drift and contrast pairs)                                                   |
| UI policy                          | `pnpm run test:ui-policy`, `pnpm run check:ui-policy`                                                |
| Styles across themes and densities | `pnpm run check:css`                                                                                 |
| Components                         | `pnpm run test:unit`, `pnpm run build:storybook`, `pnpm run test:components`, `pnpm run test:visual` |
| i18n                               | `pnpm run check:i18n`                                                                                |

Before handing off, look at the result in both themes, both densities and both languages. Update visual baselines only for intended changes, and list them in the pull request.

## Review checklist

- [ ] Roles are chosen by meaning. No new role was added for a new value only.
- [ ] No raw colors, arbitrary values, inline styles, or numeric z-index or durations. Domain code uses layout utilities only.
- [ ] Component tokens are read only by their own component.
- [ ] Color never carries meaning alone: tags have text, risk has text, priority has a label.
- [ ] Icons come from `@aster/ui/icons`. Decorative icons are hidden and icon-only buttons are labelled.
- [ ] Type uses the role steps (`text-body` by default), weights 400, 500 and 600 only, and tabular figures for numbers.
- [ ] Each header or drawer section has at most one primary button. No button is fully round.
- [ ] Checked in both themes, both densities, zh-CN and en, with the keyboard path and focus-visible.
- [ ] No scroll-linked positioning.
- [ ] Chrome animates with named properties, motion tokens and reduced-motion handling; data surfaces (rows, cells, lanes, bars) never transition or animate.
- [ ] No pixel constants in TypeScript. Axes stay disabled until measured.
- [ ] No copied adapters or helpers.
- [ ] Every focus, selection and active indicator has a tested contrast pair on its real surfaces.
- [ ] Tests fail when behavior breaks: same-node positions, exact ranges, and focus really inside the expected element.
- [ ] Any gate that blocked the work was reported, not worked around.
- [ ] The design system document and the stories are updated if a role, pattern or glyph was added.
