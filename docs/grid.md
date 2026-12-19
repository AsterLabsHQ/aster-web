# Grid and timeline

Work item tables and Gantt views are built on two render packages, `@aster/grid` and `@aster/timeline`. They are built in phases:

- **Grid**
  - G1: read-only grid (done)
  - G2: cell editing
  - G3: bulk actions and the clipboard
  - G4: trees and window eviction
- **Timeline**
  - T1: read-only timeline (done)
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

## T1: read-only timeline

### Public API

`@aster/timeline` exports `Timeline` along with its discriminated-union types (`CalendarDate`, `TimelineScale`, `TimelineMode`, `TimelineCalendar`, `TimelineTick`, `TimelineBarDetail`, `TimelineBar`, `TimelineLaneHeader`, `TimelineItemRow`, `TimelineLaneRow`, `TimelineRow`, `TimelineSplitConfig`, `TimelineGridConfig`, `TimelineItemProps`, `TimelineLaneProps`, `TimelineProps`) and pure helpers (`calendar.ts`, `scale.ts`, `packing.ts`, `navigation.ts`).

- **Discriminated row configuration (`types.ts`).** `TimelineProps<Row>` is a union of `TimelineItemProps<Row>` (`rowKind: 'item'`, where `mode: 'table' | 'split'` requires `grid`, scheduled items require a `bar`, and groups are modelled separately as `{ kind: 'group', id, label }`) and `TimelineLaneProps` (`rowKind: 'lane'`, `mode: 'split' | 'timeline'`, required `laneHeaderLabel`, `laneDetailsLabel`, `laneDetailsCloseLabel`, `laneStatSeparator`, and `grid?: never`). Both projections share one `rowCount`, a required `resultKey: string` identifying the logical query result, and a required `layoutRevision: string | number` invalidating cached offscreen measurements and re-resolving pending keyboard moves. `TimelineBar` requires a caller-formatted `accessibleDescription`, and `TimelineBarDetail` requires localized labels/text (`nodeFieldLabel`, `countFieldLabel` + exact uncapped `countText`, `filterFieldLabel` + `filterStateText`) whenever the corresponding field is present.
- **Shared window adapter (`@aster/grid`).** `@aster/grid`'s main entry exports the immutable window adapter and range helpers (`useObservedRef`, `useRect`, `useWindow`, `windowRange`, `mountedIndices`, `overscan`, `WindowAxis`, `WindowItem`, `WindowSnapshot`, `GridEmbeddedConfig`) used by both `Grid` and `Timeline`. `WindowAxis.scrollToOffset(offset, behavior?)` accepts an optional `'auto' | 'smooth'` scroll behavior (default `'auto'`) for explicit horizontal navigation actions ("Today" and cluster chooser picks, chosen through `usePrefersReducedMotion()`), while `WindowAxis.revealRange` intentionally takes **no** `behavior` parameter because APG keyboard and focus-entry reveal must always jump instantly. `createWindowStore` and the mutable `Virtualizer` instance stay private; `useRect` updates directly from `ResizeObserver` without rAF deferral and clears its retained DOM element reference on detach/unmount; `packages/timeline/src/window.ts` is retired.
- **Pure calendar helpers (`calendar.ts`).** Plain `{ year, month, day }` calendar dates with civil-day math (no `Date`, no time zones): `dayNumber`, `dateFromDayNumber`, `addDays`, `diffDays`, `dayOfWeek`, `compareDates`, `daysInMonth`, `isLeapYear`, `isValidDate`, `isWeekend`, `parseCalendarDate`, `formatCalendarDate`.
- **Scale and ticks (`scale.ts`).** Seven steps (`day` 40 px/day, `week` 20, `month` 10, `two-months` 6, `quarter` 4, `half-year` 2, `year` 1) with `dateToX`, `xToDate`, `clipIntervalToRange`, exact clipped `barRect` (preserving center and omitting out-of-range bars, with no 16 px floor), exact day-centered `milestoneRect`, `hitRegion` (separate `>= 24 × 24` target centered on the fractional date and clamped to `[0, totalWidth]`), `visibleUpperTickRect` (keeping period labels inside their visible fragment until displaced), `totalTimelineWidth`, `todayLineX`, `generateTicks` (two-tier upper/lower headers), and `nonWorkingSpans` (preserving every positive span down to 1 px isolated holidays). Clipped in-range layout dates drive packing, chronological ordering, midpoints, and vertical arrow matching while original caller dates stay for disclosure.
- **Interval packing and layout (`packing.ts`).** Deterministic greedy earliest-start packing (`packIntervals`) orders clipped in-range intervals by `(start, inputOrder)` and assigns each interval to the first sub-lane whose last bar ends strictly before the interval's start (`end < start`, inclusive calendar days). `maxOverlapDepth` computes the maximum simultaneous overlap via sweep-line and proves `laneCount === maxOverlapDepth`. `laneRowHeight`, `barSubLaneY` and `itemBarY` derive exact pixel heights and vertical offsets strictly from CSS-measured `MeasuredLaneMetrics` (zero hardcoded pixel guesses). `barContentTier` reserves title space (`min-w-12`) first and chooses progressive metadata tiers (`full`, `no-count`, `tag-title`, `icon-title`, `title-only`, `empty-bar` at `>= 24 px`, `mark-only` below `24 px`) from painted bar width and measured bar height; `crowdedBarClusters` groups all intersecting hit regions within a sub-lane (including milestones and wider neighbors) in O(N) time into one shared cluster overlay trigger with lazy detail materialization.

### Layout and shared scroll

- **Native vertical flow without an outer horizontal scroller.** `TimelineFrame` places the toolbar outside one native vertical scroll container (`h-120 overflow-x-hidden overflow-y-auto`) with no outer `overflow-x-auto` wrapper, so horizontal wheel gestures over a pane can never chain to an outer frame. Both row canvases (`Grid` `tbody` or `TimelineLaneSidebar` canvas, and `TimelinePane` `tbody`) sit in normal flow and move natively with rows placed once at their absolute virtual start (`--lane-y` / `--row-y`). There is no `--scroll-y`, no `createScrollSync`, no sticky viewport, and no phantom height box.
- **Sticky headers and clipping.** Grid `thead`, the lane heading, and the two-tier time heading use `sticky top-0 z-sticky`, while `SplitPane` root and every intervening pane wrapper between sticky headers and the vertical scroller use `overflow-x-clip overflow-y-visible`. Body wrappers use `isolate` so pinned cells and bars never paint above sticky headers.
- **Bottom horizontal strips and wheel bridge.** Grid scrolling columns and the timeline calendar each have a native horizontal scrollbar strip in a bottom row outside the vertical scroller (`TimelineStripRow` + `TimelineHorizontalStrip`), aligned to the vertical scroller's `clientWidth` on `bg-card` with a top `border-subtle` only, intrinsic native thin scrollbar height (`scrollbar-thumb` / `scrollbar-thumb-hover`), and a `--timeline-strip-min` floor. Each strip is a sibling of the pane surfaces (so strip wheel events never reach the bridge), owns its X offset, and feeds its horizontal virtualizer and bounded X translation (`--grid-x` or `--timeline-x`). Selection and pinned Grid columns stay outside the moving track with opaque fills. A narrow reviewed capability (`packages/ui/src/pan-bridge.ts`) registers exactly one passive `wheel` listener on its surface parameter, removes the matching `(surface, handler)` pair on cleanup, and executes one `strip.scrollLeft += delta` increment inside that handler to forward horizontal `deltaX` (normalized for `deltaMode`) and `Shift+wheel` `deltaY` (when `deltaX === 0`) while ignoring `ctrl`/`meta` zoom and vertical deltas and never calling `preventDefault`. No general `Element.scrollLeft` or `Event.target` host grant exists.
- **Three view modes:** `table`, `split`, and `timeline`. Observation uses node-identity lifecycle (`useObservedRef` + `useRect` + `useWindow`) so switching `table → timeline → split` cleanly attaches, measures, and reveals the active bar once the viewport finishes measuring.
- **APG Window Splitter (`packages/ui/src/split-pane/`).** `SplitPane` writes `--pane-width` (`0..8192` px) with a stable primary-pane ID referenced via `aria-controls`, a caller label identifying the primary pane, and effective bounds clamped to the vertical scroller's measured usable width (`clientWidth`) so the leading pane yields first to preserve the trailing timeline pane's measured minimum (`--timeline-pane-min`, `6rem`). Specifically, `leadingMax = min(split.max, max(0, usable - divider - trailingMin))` and the effective leading width is `clamp(preference, leadingMin, leadingMax)`, where `leadingMin` is embedded `Grid`'s measured minimum (including its 96 px scrolling reserve). When `usable - divider < leadingMin + trailingMin`, the leading pane takes `max(0, usable - divider - trailingMin)`, panning through its own strip while clipping its scrolling region; table-only (`mode: 'table'`) or timeline-only (`mode: 'timeline'`) mode suits such hosts. Clamping never overwrites the caller's stored preference, so widening the host restores it. The separator provides a 24 px unobstructed hit target (`w-6 sticky top-0 h-120`), pointer drag (preview until release, `Escape` cancels), keyboard resize (`ArrowLeft`/`ArrowRight` ±16 px, `Shift` ±64 px, `Home`/`End` bounds), and `Enter` to collapse and restore directly from the clamped controlled `width` while keeping the separator reachable. `SplitPaneMenu` provides the toolbar menu path (Narrow, Widen, Collapse/Restore, Reset).
- **Measured metrics only.** Header (`--timeline-header-h` / `--grid-header-h`), row (`--row-h`), group (`--timeline-group-h`), trailing pane minimum (`--timeline-pane-min`), bar (`--timeline-bar-h`), gap (`--timeline-bar-gap`), lane padding (`--timeline-lane-pad`), divider width, usable host width, and intrinsic single-line lane header height are measured from probes in scope. Embedded `Grid` group rows use `data-timeline-group=""` (`--timeline-group-h`) while standalone `Grid` keeps `h-11`. Both axes stay disabled until positive measurements exist and re-measure/re-anchor on density or root font-size changes.

### Two row kinds

- **Item rows (`rowKind: 'item'`).** Carry one required bar per scheduled item row (`kind: 'item'`) or an explicit group row (`kind: 'group'`) beside embedded `@aster/grid`, sharing `GridSharedVertical`, one bounded active row (`-1` header or `0..rowCount-1`, committed on shrink), and validated row identity/loading alignment. Embedded `Grid` uses a single discriminated `embedded` prop branch (`onRangeChange?: never`) and holds only its local `activeColumn`.
- **Lane rows (`rowKind: 'lane'`).** Pack each mounted lane once and share its geometry across panes. Row height is `max(packedHeight, measuredLaneHeaderHeight)` and measured by the shared virtualizer. The lane sidebar shows `Avatar` / `AgentAvatar`, truncated name and single-line stats with shared `Tooltip` hints outside the tab order, plus one keyboard-operable header popover button (`laneDetailsLabel`) disclosing the full unwrapped name and stats of the active assignee.

### Calendar marks and bars

- Caller-supplied `calendar.isNonWorking(date)` shades non-working day columns (`bg-timeline-nonworking`) and lower ticks, preserving 1 px isolated weekday holidays without dividing borders. Partial 1 px header ticks clip padding inside their inner span and omit `border-r` when `width <= 1`.
- Today is highlighted in the lower header (`bg-selected text-selected-foreground`) and drawn as a 2 px vertical line (`bg-timeline-today`) above non-working shading and behind opaque bar faces and milestone halos. When `today` lies outside `[rangeStart, rangeEnd]`, the Today button is disabled and no line is drawn; when in range, clicking Today centers `todayX` with edge clamping.
- Regular bars use opaque `bg-timeline-bar` with a 3 px `border-type-<kind>` start edge and progressive content tiers (`barContentTier`) reserving title readability (`min-w-12`) first with bounded `Tag` (`max-w-24`) and node (`max-w-24`) slots, replacing the text type `Tag` with `TypeIcon` (`sm`, including `task` / `ListTodo`) on narrower bars, stepping down to `empty-bar` at `>= 24 px`, and keeping exact painted geometry inside a `>= 24 × 24` centered hit target for `mark-only` marks below `24 px` (with `ring-border-strong` outlines and opaque `bg-card` active focus backing).
- Out-of-filter bars (`dimmed: true`) use opaque `bg-sunken`, `border-border-subtle`, `text-muted-foreground`, neutral gray `Tag`/`StatusDot`, and `border-border-strong` edges/diamonds (zero opacity reduction).
- Milestones render as rotated diamonds (`rotate-45`) with a contrasting `border-border-strong` outline inside an opaque `bg-card` gap halo, centered on their exact calendar date inside a `>= 24 × 24` hit region.
- Hovering a bar or pressing `Enter` opens a shared `BasePopover` card inside the `Scope` overlay host with full unwrapped values (wrapping `DetailTypeBadge`, stage, exact uncapped `countText`, filter state, owner, estimate, schedule, dependencies). Clicking or hovering a crowded cluster opens a shared chooser card (`data-timeline-cluster`) listing all intersecting members in that sub-lane; pressing `Enter` on any clustered bar preserves its imperative item override (`details.reason === 'imperative-action'`) and opens that bar's detail card directly. Any scroll in the timeline closes a card opened by hover and the lane hints, because they follow their anchor and would otherwise slide under the resting pointer and take its wheel events. After a scroll, hover opens nothing until the pointer moves again. A card opened with `Enter` or a click stays open.

### Keyboard and accessibility model

- Follows the WAI-ARIA APG grid pattern. The timeline pane (`table[role="grid"]`) is **one tab stop** (`tabIndex={0}`) with `aria-colcount` (`1` for item rows, `-1` for variable-length lane rows) and `aria-activedescendant` referencing the active bar's `<td>` (`gridcell`), whose `aria-colindex` is its stable 1-based chronological ordinal computed before horizontal filtering.
- `ArrowLeft` / `ArrowRight` and `Home` / `End` traverse clipped in-range bars within the active row in stable `(start, inputOrder)` order, matching packing and DOM order. `Ctrl+Home` / `Ctrl+End` jump to the first/last row.
- `ArrowUp` / `ArrowDown` and `PageUp` / `PageDown` skip only known-empty rows and choose the bar whose clipped midpoint is closest to the current bar's midpoint (ties broken by `(start, inputOrder)`). Crossing into an unloaded row records a `BoundPendingMove` bound to `{ resultKey, rangeKey, sourceRow, sourceBarId }`, scrolls the shared window to request the range, clears `aria-activedescendant`, and resolves automatically once data or `layoutRevision` updates (`resolveBoundPendingMove`) — restoring the source position on `Escape` or when all remaining rows resolve empty/out-of-range, and resetting on `resultKey` change.
- Active bar reveal runs on BOTH horizontal (`WindowAxis.revealRange`) and vertical sub-lane (`WindowAxis.revealItemSubRange`) axes on focus entry (via a narrow `<table>`-only `onFocus` capability in `packages/ui/src/`), keyboard selection, Grid active-row handoff, mode switches once measured, density/font re-anchoring, and `Enter`.
- `Enter` opens the active bar's detail card in interactive mode directly (moving focus inside the card, including upgrading an open hover card or overriding a crowded cluster); `Escape` closes it and returns focus to the timeline grid. Pointer hover opens passively without moving focus away from another focused control.
- Each bar's concise caller-formatted accessible name sits in `<span className="sr-only">` inside the bar trigger (visual chrome is `aria-hidden="true"`), paired with an outside-table `sr-only` `aria-describedby` description carrying the caller's `accessibleDescription` (and active assignee summary in lane mode).

### Tokens and geometry

- **Work item type, scrollbar and component color tokens:**
  - `type-task`: `blue.light.9` / `blue.dark.9` (`ListTodo` glyph in `TypeIcon`);
  - `scrollbar-thumb` and `scrollbar-thumb-hover`: `gray.light.9` / `gray.dark.9` and `gray.light.10` / `gray.dark.10` (≥ 3:1 against `fields`, `rows` and `timeline` surfaces in both themes);
  - `timeline-nonworking`: `gray.light.3` / `gray.dark.2`;
  - `timeline-today`: `indigo.light.9` / `indigo.dark.11`;
  - `timeline-bar`: `gray.light.2` / `gray.dark.5`.
- **Component, density and motion tokens (`packages/tokens/src/component.tokens.json`, `semantic.tokens.json`):** `timeline-header` (56 px), `timeline-group` (44 px), `timeline-pane-min` (96 px / `6rem`), `timeline-strip-min` (8 px / `0.5rem`), `timeline-bar` (28 / 24 px), `timeline-bar-gap` (4 px), `timeline-lane-pad` (6 / 4 px), `delay-intent` (250 ms) and `animation-pulse` (`aster-pulse`, 1600 ms). The token generator enforces exact density membership (`comfortable`, `compact`) and strictly positive dimension values (`> 0`) with failing mutations in `packages/tokens/fixtures.mjs`, and `tooling/check-ui-policy/css.mjs` probes the timeline metric, strip-floor, scrollbar, pulse and delay rules in `packages/ui/src/styles.css` across both densities with wrong-value mutations in `tests/css/mutations.mjs`.
- **Contrast pairs (`packages/tokens/src/contrast.json`):** `type-foreground` on `type-task` ≥ 3; `foreground` and `muted-foreground` on `timeline` ≥ 4.5; `ring` on `timeline-bar`, `sunken`, `accent`, `card`, `rows` and `timeline-nonworking` ≥ 3 (`timelineFocusIndicator` and `timelineMarkFocus`); `border-strong` on `card`, `sunken`, `rows`, `timeline` and `timelineMarkOutline` (`card`, `sunken`, `accent`, `timeline-nonworking`) ≥ 3; `timeline-today` on `card`, `sunken`, `rows` and `timeline` ≥ 3, all with failing mutations in `packages/tokens/fixtures.mjs`.
- **Geometry registry (`tooling/check-ui-policy/geometry.json`):**
  - `packages/grid/src/geometry.ts`: `--grid-x` (`-65536..0`);
  - `packages/ui/src/split-pane/geometry.ts`: `--pane-width` (`0..8192`);
  - `packages/timeline/src/geometry.ts`: `--lane-y` (`0..16777216`), `--lane-height` (`24..65536`), `--timeline-height` (`0..16777216`), `--timeline-width` (`0..16777216`), `--timeline-x` (`-16777216..0`), `--bar-x` (`0..16777216`), `--bar-width` (`1..16777216`). (`--scroll-y` deleted.)

### Stories, tests and contract adjustments

- **Stories (`apps/storybook/src/timeline.stories.tsx`):** `PlanGantt` (10,000 item rows beside `Grid`), `PeopleSchedule` (200 people over 3 months with overlapping packed bars, exact count `123`, and isolated Wednesday Dec 23 holiday), `Scales` (all 7 steps starting at week scale), `ScalesYear` (year-scale baseline showing exact tiny marks, milestones, crowded clusters, and 1 px isolated holiday), `Loading` (strictly range-driven loading, pending unloaded keyboard navigation skipping known-empty row 20, `resultKey` replacement, count shrink 200 → 10 → 0 and regrowth), and `Empty`. All 6 stories are registered across all 8 cells in `tooling/browser-plan.mjs` and `tests/browser/visual.spec.ts`.
- **Play, unit and browser proofs:** synchronous single-evaluation native vertical scroll proof on the same connected row nodes, exact row 500 top relative to sticky header and last row 9999 visibility, identical mounted `data-index` sets, embedded `grouped` group-row height matching `--timeline-group-h`, 20 px root font scaling against mounted bar faces and live density switching at scroll depth, mode remount (`initialMode: 'table'` → `timeline` → `split`) with focus-entry reveal, 15-sub-lane vertical sub-range reveal, trusted individual horizontal wheel and `Shift+wheel` pan gestures (with `Shift+wheel` vertical movement derived from an off-bridge `overflow-y: auto` probe, zoom-predicate exclusion verified via dispatched `Ctrl`/`Meta` `WheelEvent`s leaving both strips and `scrollTop` unchanged, and `innerWidth === viewportWidth` asserted at the start and end of every grid and timeline check), narrow-host (`420 × 720`) leading-yields-first clamping preserving `trailingWidth === timeline-pane-min` with `elementFromPoint` verified inside the timeline surface before centre wheeling and stored preference restored on widening, embedded Grid horizontal strip with real `th`/`td` pins and `F2` reveal after X reset, APG splitter (`aria-controls`, measured usable width & min reserve, mixed menu-collapse + `Enter` restore, committed drag and `Escape` cancel), middle-date Today centering and out-of-range Today disabling, sticky upper-tier labels and 1 px `endOnJan1` final ticks, real `elementsFromPoint` layering, hover focus preservation and hover→Enter transition, Year-scale real-coordinate cluster clicks and direct `Enter` override, active-lane keyboard disclosure, and React Compiler evidence for `timeline.tsx`, `grid.tsx`, `window.ts`, and both stories.
- **Contract adjustments:**
  - `GridProps<Row>` is a discriminated union between standalone mode (`embedded?: undefined`, required `onRangeChange`) and embedded mode (`embedded: GridEmbeddedConfig`, `onRangeChange?: never`); standalone `Grid` behavior and all 40 G1 Chromium baselines remain unchanged.
  - `@aster/grid` exports the shared immutable window hooks and range helpers from its existing main entry without re-exporting `createWindowStore` or adding a new subpath.
  - `packages/ui/src/pan-bridge.ts` holds the sole reviewed passive `wheel` + `strip.scrollLeft +=` capability in `tooling/deps/capabilities.mjs` and `tooling/conflicts/host.mjs`, verified by TypeScript symbol identity with no `Element.scrollLeft` or `Event.target` host grant.
  - `packages/ui/src/motion.ts` holds the sole reviewed `window.matchMedia('(prefers-reduced-motion: reduce)')` + `.matches` + paired `'change'` listener capability in `tooling/deps/capabilities.mjs` and `tooling/conflicts/host.mjs`, verified by TypeScript symbol identity.
  - `packages/ui/src/` holds a narrow `<table>`-only `onFocus` capability in `tooling/deps/capabilities.mjs` and `tooling/check-ui-policy/i18n.mjs` for grid/timeline focus-entry reveal (`onBlur`, `onFocusCapture`, `onFocusIn`, non-`table` tags, and non-UI files stay rejected), and a narrow `<div>`-only `onScrollCapture` capability for closing hover cards (`onScroll`, other tags, and non-UI files stay rejected).
  - `SplitPaneMenu` provides the toolbar menu path while `Enter` on the separator follows the APG window splitter collapse/restore contract directly from controlled `width`.

### Known limits (T1)

- **Calendar year domain:** `calendar.ts` targets standard 4-digit Gregorian civil years (`0000`–`9999`). Signed negative years and 5+-digit years are outside the supported scheduling domain (`formatCalendarDate` pads to 4 characters without separate sign handling).
- **Extreme lane and canvas extents:** Geometry bounds cap `--lane-height` at `65,536 px` (above ~2,047 simultaneously overlapping sub-lanes in comfortable density) and horizontal/vertical canvas coordinates at `16,777,216 px`. Coordinate rebasing is deferred until larger extents are needed.

The T2 and T3 contracts follow after T1 ships. They cover these server needs:

- dependencies typed FS, SF and FF, with routing in a Worker;
- the critical path computed on the server;
- schedule edits through preview and then confirm, with the confirmation bound to the preview hash.
