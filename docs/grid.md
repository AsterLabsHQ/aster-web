# Grid and timeline

Work item tables and Gantt views are built on two render packages, `@aster/grid` and `@aster/timeline`. They are built in phases:

- **Grid**
  - G1: read-only grid (done)
  - G2: cell editing
  - G3: bulk actions and the clipboard
  - G4: trees and window eviction
- **Timeline**
  - T1: read-only timeline
  - T2: dependencies and the critical path
  - T3: schedule editing

This document holds the contracts for G1 and T1. Later phases get their contracts when they start.

## Decisions

- **Rendering:** DOM with virtualization, not canvas.
- **Dependencies:** headless TanStack Table v9 and TanStack Virtual. No ready-made grid or Gantt library.
- **The server owns all row ordering.** It sorts, filters and groups rows, and computes tree structure, scheduling and the critical path. The client renders the windows of display rows it is given and asks for more by range.
- **No copy and no data access inside the render packages.** Every visible or accessible string comes in through props: labels, empty text and formatted values. Dates and numbers also arrive formatted, or through caller formatters. The packages take rows, columns and callbacks only. They take no session, no generated DTOs and no per-cell store subscriptions.
- **Visual parts live in `@aster/ui`, behavior lives in the render packages.**
  - Outside `packages/ui`, the UI policy allows only layout classes. So the grid and timeline chrome are `@aster/ui` parts, and the render packages compose them.
  - These parts are header cell, row, cell, group row, bar, scale header and non-working column.
- **Geometry only through registered variables.** Positions and sizes are written with `element.style.setProperty`, and only from the files and variables listed in `tooling/check-ui-policy/geometry.json`. Every new variable gets an entry with px bounds.

## Packages

| Package           | Path                | May import                                                                               |
| ----------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| `@aster/grid`     | `packages/grid`     | `react`, `@aster/ui`, `@aster/tokens`, `@tanstack/react-table`, `@tanstack/virtual-core` |
| `@aster/timeline` | `packages/timeline` | `react`, `@aster/ui`, `@aster/tokens`, `@aster/grid`, `@tanstack/virtual-core`           |

- **Versions.** The catalog pins `@tanstack/react-table` 9.3.1 and `@tanstack/virtual-core` 3.21.0.
- **Heavy packages.** Both are heavy in `tooling/deps/policy.mjs`. They are reached only through registered deferred loaders and never from the shell entry. Domains import only their types.
- **Storybook.** Storybook may import both packages.
- **Table API.** Use the v9 API only:
  - `useTable` with an explicit `features` list;
  - no `stockFeatures`;
  - no `@tanstack/react-table/legacy`.
- **React Compiler.** Follow the TanStack Table React Compiler guide. Where a nested component receives only stable table objects, subscribe it explicitly with `table.Subscribe`.

## G1: read-only grid

### Backend requirements

The server supplies the total display count, ordered row windows, group counts and tree structure. For **every tree item**, including leaves and root siblings, the caller must pass the server's one-based `posInSet` and the total sibling `setSize`. Positions are relative to the complete sibling set under the same parent in the current result. They cannot be derived from the loaded rows or the global display index. Flat items and group rows omit both values.

### Public API

```ts
type CellContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'options'
      options: readonly { label: string; hue: OptionHue }[]
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | { kind: 'person'; name: string; memberId: string; agent?: boolean }
  | { kind: 'date'; text: string } // already formatted, e.g. "12-10 → 12-24"
  | { kind: 'node'; name: string; state: string; hue: OptionHue }
  | { kind: 'risk'; text: string; tone: 'destructive' | 'warning' }
  | { kind: 'link'; text: string; onOpen: () => void }
  | { kind: 'empty' }

type GridColumn<Row> = {
  id: string
  header: string
  width: number // px
  minWidth: number
  maxWidth: number
  pinned?: 'start'
  rowHeader?: true // the title column; exactly one column
  align?: 'start' | 'end'
  sort?: 'ascending' | 'descending' // shown with aria-sort, applied by the server
  cell: (row: Row) => CellContent
}

type DisplayRow<Row> =
  | ({
      kind: 'item'
      id: string
      row: Row
      expanded: boolean
    } & (
      | { depth: 0; expandable: false; posInSet?: never; setSize?: never }
      | {
          depth: number
          expandable: boolean
          posInSet: number
          setSize: number
        }
    ))
  | {
      kind: 'group'
      id: string
      label: string
      count: number
      countLabel: string
      collapsed: boolean
    }

type GridProps<Row> = {
  label: string
  columns: readonly GridColumn<Row>[]
  rowCount: number // total display rows, including group rows
  getRow: (index: number) => DisplayRow<Row> | undefined // undefined = not loaded yet
  onRangeChange: (start: number, end: number) => void // visible range plus overscan
  selection: ReadonlySet<string>
  onSelectionChange: (ids: Set<string>) => void
  selectRowLabel: (row: Row) => string // accessible name of the row checkbox
  onGroupToggle: (groupId: string) => void
  onExpandToggle: (rowId: string) => void
  onColumnResize: (columnId: string, width: number) => void
  resizeLabel: (header: string) => string
  resizeMenu: (header: string) => string
  narrowLabel: string
  widenLabel: string
  selectionHeader: string
  formatCount: (count: number, capped: boolean) => string
  formatRowNumber: (number: number) => string
  tree?: boolean
  emptyText: string // the "暂无" cell
  rowNumbers?: boolean
}
```

The grid owns these states:

- the active cell;
- the scroll position;
- an in-progress resize.

The caller owns everything else through these props.

Provide `tree` for hierarchical windows so semantics persist when the rendered rows contain only top-level leaves. The leading column combines selection and the optional one-based display number. The caller supplies the header, number and badge formatters, separate count labels with plural forms, and all resize menu labels. The title stays pinned after the leading column, followed by any other explicitly pinned columns.

The leading column uses compact padding and a check-square icon named by `selectionHeader`. It is at least 40 px wide. A measured sample includes the checkbox slot, gap, padding and the largest row number formatted by the caller. This width also accounts for the divider and pixel rounding. The header icon labels the column and has no bulk action in G1. `GridFrame` also shows the caller's `emptyText` when there are no rows. Option slots reserve up to 80 px each with 4 px gaps and reserve 40 px for a localized overflow count when necessary.

### Layout and visuals

Follow design-system §10 Table exactly:

- **Container.** `card` with a `border` and `rounded-md`.
- **Header.**
  - Sticky, `table-header-h`, `sunken` background, `muted-foreground` labels in `text-caption` at weight 500.
  - The header must be opaque. Never put `backdrop-filter` on sticky parts, because it makes Chromium flicker under virtual scroll.
- **Rows.**
  - Height is `--row-h`, with `border-subtle` row and column lines.
  - Hover uses `table-row-hover`, and selected rows use `table-row-selected`.
  - The active cell has a 2 px inset `primary` outline.
- **Pinned columns.**
  - The pinned start columns are the checkbox and optional row number, then the `rowHeader` column.
  - They stay sticky on the inline axis at `z-sticky`.
  - Pinned columns always render and do not take part in column virtualization.
  - If a scrolling column exists, reserve 96 CSS px of the inner viewport for scrolling content. Reserve the measured selection width and all pinned minima first. Allocate extra width in pinned order up to each requested size. The table's minimum outer width equals those minima, the selection width, the scrolling reserve and both 1 px borders. A narrower container scrolls horizontally around that table. The cap affects presentation without overwriting caller preferences.
- **Group rows.** A full-width row containing:
  - a chevron toggle;
  - the label in `text-body` at weight 500;
  - a neutral `CountBadge`, using `countLabel` as its accessible text.
- **Tree rows.** The `rowHeader` cell is indented by `depth`, in steps of 20 px (`ps-5` per level). Every level reserves the same 1.5 rem disclosure slot. Leaves use an aria-hidden spacer.
- **Rows that are not loaded yet** render `Skeleton` bars in their cells.
- **Cell contents** use only existing `@aster/ui` components:

  | Kind    | How it renders                                                                                                         |
  | ------- | ---------------------------------------------------------------------------------------------------------------------- |
  | text    | one line with an ellipsis and a full-value hint                                                                        |
  | options | `Tag`s that fit, then `+N` from `overflowText`, with `overflowLabel` as its accessible text                            |
  | person  | `Avatar` and the name                                                                                                  |
  | date    | tabular figures                                                                                                        |
  | node    | `StatusDot`, then the name and the state                                                                               |
  | risk    | `destructive-text` or `warning-text`                                                                                   |
  | link    | a native button styled as link text, outside the tab order. Cell pointer-down, Enter and assistive clicks open it once |
  | empty   | `emptyText` in `muted-foreground`                                                                                      |

- **New visual parts** go in `packages/ui/src/grid-parts.tsx` and are exported from `@aster/ui`. They are presentational only, and they forward refs and ARIA attributes. Give them a story and add them to `docs/components.md`.

Hovering a data value or making its cell active reveals its full text through a shared tooltip. Hints add no tab stops. The disclosure owns its pointer gesture separately from the link. Sort arrows point up for ascending and down for descending. Unsorted columns have no arrow.

### Virtualization

The two axes use Virtual Core directly. Each adapter owns one instance and publishes cached, immutable `{ items, totalSize, range, count }` snapshots via `useSyncExternalStore`. React renders from snapshots. Layout effects apply options and manage the instance lifecycle. The table registers `columnSizingFeature`, `columnPinningFeature` and `rowSelectionFeature`. Rows subscribe to the corresponding selection through `table.Subscribe`.

The scrollport is 30 rem tall and group rows are 2.75 rem tall. Core observes the actual scrollport, header and a density-sized row sample. Both axes use coordinates relative to the scrolling data. Subtract the sticky header height or frozen width before extracting visible items, paging or reporting. Font and density changes invalidate measurements and keep the active anchor. Horizontal overscan is two columns. Range reports use zero-based half-open intervals and exclude detached focus anchors. `useDensity` reads the nearest UI scope and triggers measurement when it changes.

- **Rows.** One TanStack Virtual row virtualizer on the scroll element.
  - Group rows and data rows differ in height, so measure each mounted row. Use the estimate only for rows never seen.
  - Overscan is 6 rows.
  - The active row must always stay mounted. Include its index through `rangeExtractor`.
- **Columns.** A second, horizontal virtualizer covers the unpinned columns only.
- **Spacers.** Fill the scroll space with spacers sized through registered geometry variables in `packages/grid/src/geometry.ts`. Keep the existing `--column-width`, and add only the variables you need, each with px bounds.
- **Range reporting.** Call `onRangeChange` when the overscanned range changes. Only report a snapshot for the current row count. Clearing the result reports `[0, 0)`. Never call it on every scroll event if the range is unchanged.
- **Density.** When `Scope` density changes, remeasure.
- **No animation.** Never animate rows during scroll (design-system §6).

### Keyboard and accessibility (W3C APG data grid)

- **Roles.**
  - The scrollport is a native `table` with a `thead` and `tbody`. The UI parts use native `tr`, `th` and `td` semantics. Group cells use only `aria-colspan` for the span.
  - The root is `role="grid"`. It becomes `treegrid` when any row is expandable or has `depth > 0`.
  - The root has `aria-label`, `aria-rowcount` (total rows + 1 for the header), `aria-colcount` and `aria-multiselectable="true"`.
  - Rows have the implicit row role and a 1-based `aria-rowindex`. Selected rows have `aria-selected="true"`. Expandable tree rows have `aria-expanded`, and tree rows have `aria-level`, `aria-posinset` and `aria-setsize`. In a flat grid, the group toggle button carries `aria-expanded`.
  - Cells are native `td` elements with `aria-colindex`. The loaded `rowHeader` uses a body `th`. Unloaded rows use ordinary cells with skeletons. Headers are `th` with `aria-sort` when sorted. Each column header uses its visible label as its accessible name so the menu and resize value are announced separately.
  - A group row is one `gridcell` spanning all columns via `aria-colspan`.
- **Focus.**
  - The grid is a single tab stop. Focus stays on the grid's focusable element, and the active cell is exposed through `aria-activedescendant`.
  - The active cell scrolls into view through the virtualizer, not through `scrollIntoView`.
- **Keys.**

  | Key                    | Action                                                                                                                      |
  | ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
  | Arrow keys             | Move between cells                                                                                                          |
  | Home and End           | Row start and end                                                                                                           |
  | Ctrl+Home and Ctrl+End | First column header (reset both scroll axes) and last cell                                                                  |
  | Page Up and Page Down  | Move by the visible row count                                                                                               |
  | Space                  | On an item row, toggle its selection                                                                                        |
  | Shift+Space            | Select the row                                                                                                              |
  | Enter                  | Open the column header menu, toggle a group, open a link (including a linked parent), or toggle a non-link expandable title |
  | Left and Right         | On a tree row header cell, collapse and expand first, then move                                                             |

- **Column resize.**
  - Group destinations always use column zero and reveal the group controls. Right expands a collapsed linked parent and Left collapses an expanded one. Enter opens its link.
  - Enter on a data column header opens the resize menu. Choosing an action or dismissing the menu returns focus to the same header through the table's active descendant.
  - F2 reveals the trailing edge of the active column and keeps it visible through keyboard width changes. F2 focuses the separator of the active column, or the title from the selection column. Enter or Escape restores table focus. `useGridFocus` and `useHandleFocus` keep focus operations in UI. Checkbox and Menu use their `inGrid` mode to keep one tab stop. The header menu offers 8 px narrower and wider actions and receives `gridRef` to return focus after dismissal.
  - The header edge is a focusable `role="separator"` with `aria-orientation="vertical"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and `aria-label={resizeLabel(header)}`.
  - Arrow Left and Right change the width by 8 px. With Shift held, they change it by 32 px.
  - Dragging changes the width live, and `onColumnResize` fires on release. Escape cancels the preview without committing.
  - Resizing never changes row heights.

### Stories and tests

**Stories (`apps/storybook/src/grid.stories.tsx`)** use deterministic fixtures from a seeded generator, with no random data at runtime:

- `WorkItems`: 10,000 rows by 30 columns, covering every cell kind;
- `Grouped`: three groups, one of them collapsed;
- `Tree`: three levels;
- `Loading`: the first 50 rows load initially. Controls load the rest and shrink the result to ten or zero;
- `Empty`.

All strings come from the i18n catalogs. Person names follow the Avatar data rule.

**Play tests:**

- **Keyboard.** One tab stop, and arrow moves update `aria-activedescendant`.
- **Navigation.** Ctrl+End reaches the last row, and the active row stays mounted after the mouse scrolls away and back.
- **Selection.** Space toggles a row's selection, and `aria-selected` follows.
- **Rows.** Enter toggles a group row, and Left and Right on a tree row header cell collapse and expand it.
- **Resize.** The keyboard changes `aria-valuenow`, and `onColumnResize` fires once on release.
- **Virtualization bound.** After scrolling to the end of `WorkItems`, the mounted row count is at most visible rows + 2 × overscan + 1. The mounted unpinned column count is also bounded.
- **Range reporting.** `onRangeChange` reports the visible range, and does not fire on a scroll that keeps the same range.
- **Compiled build.**
  - The production build checks each of controls, the grid story, `grid.tsx` and `window.ts` for an actual compiler-runtime import with bindings. Negative fixtures with a compiled story omit each grid module independently. Selection and resize still re-render under the React Compiler. Check how `test:components` builds Storybook.
  - If it does not use a production build, add the production check required by AGENTS.md "Rendering and performance".

**Unit tests** cover the pure helpers:

- range calculations;
- the APG key map;
- the aria index math.

## T1: read-only timeline (next run, not in G1)

- **Layout.** `Timeline` renders beside `Grid` in a single vertical scroll container and shares the grid's row virtualizer, so rows align exactly.
  - The modes are table only, table and timeline, and timeline only.
  - A draggable split uses the existing `--pane-width` split-pane geometry. It has a keyboard path and a menu path.
- **Two row kinds:**
  - **Item rows** carry one bar per row, for the plan-table Gantt.
  - **Lane rows** carry many bars per row, for the 人员排期 resource view.
    - Bars that overlap in time are packed into the fewest sub-lanes by a pure helper.
    - The row height follows the sub-lane count and is measured by the shared virtualizer.
    - The row header shows an `Avatar`, the name and caller-formatted stats, such as scheduled count, total estimate and unscheduled count.
- **Scale.**
  - Steps are day, week, month, two months, quarter, half year and year.
  - A two-tier header, for example month over day.
  - Pure date↔x helpers over calendar days, with no time zones.
  - Horizontal virtualization over time.
- **Calendar marks.**
  - Non-working days, from the caller's calendar, shade whole columns.
  - Today is highlighted in the header and drawn as a line.
  - A "today" action scrolls to today.
- **Bars.**
  - A light surface with a 3 px start edge in the work item `type-<kind>` color.
  - Content inside the bar: a type `Tag`, the title, the current node with a `StatusDot`, and a trailing count.
  - Out-of-filter bars are dimmed.
  - Milestones are diamonds.
  - Each bar is focusable. Its accessible name is caller-formatted, for example "名称，开始 12-10，结束 12-24".
  - A hover card shows the owner, estimate, schedule and dependencies, all caller-formatted.
- **New tokens.** Add these as component tokens, with contrast pairs where text sits on them:
  - non-working column fill;
  - today line;
  - bar surface.
- **Geometry.** Keep `--lane-y` in `packages/timeline/src/geometry.ts`, and add the bar x and width variables there.

The T2 and T3 contracts follow after T1 ships. They cover these server needs:

- dependencies typed FS, SF and FF, with routing in a Worker;
- the critical path computed on the server;
- schedule edits through preview and then confirm, with the confirmation bound to the preview hash.
