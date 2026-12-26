# Grid and timeline

Pass `opened={{ id, index }}` to the grid or an item timeline. The zero-based index includes group rows. A new id moves the active row and reveals it without taking focus. The column stays put. An edit delays the move until it ends. Loading or reordering rows updates the mark by id. Closing clears the mark and leaves the cursor in place. Focus the element in `focusRef` to resume keyboard navigation.

Work item tables and Gantt views are built on two render packages, `@aster/grid` and `@aster/timeline`. They are built in phases:

- **Grid**
  - G1: read-only grid (done)
  - G2: cell editing
  - G3: cell ranges, the clipboard, undo and bulk actions
  - G4: trees and window eviction
- **Timeline**
  - T1: read-only timeline (done)
  - T2: dependencies and the critical path
  - T3: schedule editing
  - T4: dependency editing on the canvas

This document holds the contract of every phase that has started.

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
  onSort?: () => void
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
      depth?: number
      label: string
      count: number
      countLabel: string
      collapsed: boolean
    }

type GridProps<Row> = {
  label: string
  fill?: boolean // standalone grid only
  columns: readonly GridColumn<Row>[]
  rowCount: number // total display rows, including group rows
  getRow: (index: number) => DisplayRow<Row> | undefined // undefined = not loaded yet
  onRangeChange: (start: number, end: number) => void // visible range plus overscan
  selection: GridSelection
  onSelectionChange: (selection: GridSelection) => void
  itemCount: number
  rowIds: (
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  bulkBar?: GridBulkBar
  selectRowLabel: (row: Row) => string // accessible name of the row checkbox
  onGroupToggle: (groupId: string) => void
  onExpandToggle: (rowId: string) => void
  onColumnResize: (columnId: string, width: number) => void
  resizeLabel: (header: string) => string
  resizeMenu: (header: string) => string
  narrowLabel: string
  widenLabel: string
  selectAllLabel: string
  formatCount: (count: number, capped: boolean) => string
  formatRowNumber: (number: number) => string
  tree?: boolean
  emptyText: string // the "暂无" cell
  rowNumbers?: boolean
}
```

The grid owns these states:

- the active cell and the far corner of a cell range;
- the scroll position;
- an in-progress resize.

The caller owns everything else through these props.

Provide `tree` for hierarchical windows so semantics persist when the rendered rows contain only top-level leaves. The leading column combines selection and the optional one-based display number. The caller supplies the header, number and badge formatters, separate count labels with plural forms, and all resize menu labels. The title stays pinned after the leading column, followed by any other explicitly pinned columns.

The leading column uses compact padding and a select-all checkbox named by `selectAllLabel`. It is at least 40 px wide. The row number and the checkbox share one slot, so nothing moves when one replaces the other. The slot is as wide as the checkbox or the largest row number formatted by the caller, whichever is wider. A measured sample includes this slot and the padding. This width also accounts for the divider and pixel rounding. `GridFrame` also shows the caller's `emptyText` when there are no rows. Option slots reserve up to 80 px each with 4 px gaps and reserve 40 px for a localized overflow count when necessary.

### Layout and visuals

Follow design-system §10 Table exactly:

- **Container.** `card` with a `border` and `rounded-md`.
- **Header.**
  - Sticky, `table-header-h`, `sunken` background, `muted-foreground` labels in `text-caption` at weight 500.
  - The header must be opaque. Never put `backdrop-filter` on sticky parts, because it makes Chromium flicker under virtual scroll.
- **Rows.**
  - Height is `--row-h`, with `border-subtle` row and column lines.
  - Hover uses `table-row-hover`, and selected rows use `table-row-selected`.
  - The active cell has a 2 px inset `ring` outline.
  - That outline says "the keys go here", so it shows only while they do: the table has the focus, or an editor, menu or picker that the table opened has it. Without the focus the table shows no outline, no fill handle and no resting edit glyph. The position stays: when the focus comes back, the same cell has the outline again.
  - In a Gantt view, only the pane with focus shows its active cell or bar. The lane tint follows the bar. A card, chooser or date picker keeps focus in its pane.
  - Nothing else depends on the focus. The fill of a range, the fill of selected rows, the mark of the open item, an open editor and the outline of an invalid cell look the same without it.
  - A grid with keyboard focus has a 2 px inset `ring` outline around its frame, drawn above the rows and pinned cells. In a Gantt view, the focused pane has the same outline around its visible part, including its header. A press focuses without the outline, and an edit restores it only if a key opened the editor. Focusing a pane scrolls the rows only to reveal an active row or bar that is out of view.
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

  | Kind    | How it renders                                                                                                              |
  | ------- | --------------------------------------------------------------------------------------------------------------------------- |
  | text    | one line with an ellipsis and a full-value hint                                                                             |
  | options | `Tag`s that fit, then `+N` from `overflowText`, with `overflowLabel` as its accessible text                                 |
  | person  | `Avatar` with optional image or `AgentAvatar`, and the name                                                                 |
  | people  | `AvatarGroup` with localized overflow and an accessible label                                                               |
  | date    | tabular figures                                                                                                             |
  | node    | `StatusDot`, then the name and the state                                                                                    |
  | risk    | `destructive-text` or `warning-text`                                                                                        |
  | link    | a native button styled as link text, outside the tab order. Clicking the link text, Enter and assistive clicks open it once |
  | empty   | `emptyText` in `muted-foreground`                                                                                           |

- **New visual parts** go in the file of their concern in `packages/ui/src/`, such as `grid-cell.tsx` or `grid-controls.tsx`, or in `grid-value.tsx` when a page without a table shows them too, and are exported from `@aster/ui`. They are presentational only, and they forward refs and ARIA attributes. Give them a story and add them to `docs/components.md`.

Hovering a data value or making its cell active reveals its full text through a shared tooltip. Hints add no tab stops. Scrolling dismisses hover hints and cancels delayed opens until the pointer moves a nonzero distance. This keeps a moving hint from intercepting wheel events under a resting pointer. The grid frame observes standalone scrolling, and the timeline frame shares its scroll state with the embedded grid. A hint opened for the keyboard-active cell stays open while the grid scrolls that cell into view.

Pressing blank space in a link cell activates the cell without opening the link. This applies to read-only cells too. The disclosure owns its pointer gesture separately from the link. Sort arrows point up for ascending and down for descending. Unsorted columns have no arrow.

When a column provides `onSort`, clicking the header label or pressing Enter calls it. The caller replaces the sort and supplies the resulting rows. Only the first sort gets an arrow. Group rows use `depth` to indent nested groups, starting at zero.

### Virtualization

The board uses the same window adapter. Its column window receives the scroll element and the start offset from the frame. It keeps the first visible card in place when an earlier card changes height, including during upward scrolling. Page keys use `indexAt` to find a card outside the mounted window.

Each axis owns one Virtual Core instance. `useWindow` publishes an immutable snapshot only when items, total size, range, count or requested measurements change. The upper tick labels and the open picker subscribe to `WindowOffsets` separately. Core reads the scroll bounds before the strip updates the pane translation.

`useMountedRows` keeps the mounted rows and the focus anchor. It drops rows as they leave the window. Keep `getRow` stable while the data is unchanged. Replace it when rows load or change. A new result, count or layout revision also resets the cache. The grid, bars and lanes render each row separately. Grid rows subscribe to their own selection through `table.Subscribe`.

The scrollport is 30 rem tall by default. With `fill`, it takes the height of its container. It turns off the scroll anchoring of the browser, because a new order must not move the view. Group rows are 2.75 rem tall. Core observes the actual scrollport, header and a density-sized row sample. Both axes use coordinates relative to the scrolling data. Subtract the sticky header height or frozen width before extracting visible items, paging or reporting. Font and density changes invalidate measurements and keep the active anchor. Horizontal overscan is two columns. Range reports use zero-based half-open intervals and exclude detached focus anchors. `useDensity` reads the nearest UI scope and triggers measurement when it changes.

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

  | Key                    | Action                                                                                                                                                            |
  | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Arrow keys             | Move between cells                                                                                                                                                |
  | Home and End           | Row start and end                                                                                                                                                 |
  | Ctrl+Home and Ctrl+End | First column header (reset both scroll axes) and last cell                                                                                                        |
  | Page Up and Page Down  | Move by the visible row count                                                                                                                                     |
  | Space                  | Toggle the selection of the row, or of all rows in a range. On the header checkbox, select or clear every row                                                     |
  | Shift+Space            | Select the row, or all rows in a range                                                                                                                            |
  | Ctrl+A                 | Select every row of the result                                                                                                                                    |
  | Enter                  | Toggle the header checkbox, sort a sortable column, open a column menu, toggle a group, open a link or toggle a non-link expandable title                         |
  | Shift+Enter            | Open the column menu on a sortable header                                                                                                                         |
  | F2                     | On a column header cell, focus its resize separator (or the title separator from the selection header); on a body cell, edit when editable (no-op when read-only) |
  | Left and Right         | On a tree row header cell, collapse and expand first, then move                                                                                                   |

- **Column resize.**
  - Group destinations always use column zero and reveal the group controls. Right expands a collapsed linked parent and Left collapses an expanded one. Enter opens its link.
  - Keyboard column resize lives on the header row (`activeRow === -1`), through `F2` or the `Enter` menu, giving `F2` one meaning per row type in every grid instead of a grid-mode-dependent shortcut. On body rows, `F2` means edit and is a no-op on read-only cells (including in read-only grids and on the selection column).
  - Enter on a data column header opens the resize menu. Choosing an action or dismissing the menu returns focus to the same header through the table's active descendant.
  - The open menu follows its column by ID and closes if that column disappears.
  - On a header cell, `F2` reveals the trailing edge of that column, keeps it visible through keyboard width changes, and focuses the column's separator (or the title column's separator from the selection header). Enter or Escape restores table focus. `useGridFocus` and `useHandleFocus` keep focus operations in UI. Checkbox and Menu use their `inGrid` mode to keep one tab stop. The header menu offers 8 px narrower and wider actions and receives `gridRef` to return focus after dismissal.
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
  - Web and Storybook share `tooling/vite-compiler.ts` with `panicThreshold: 'all_errors'`, so any component or hook that React Compiler skips fails the build, and `check:chunks` checks that the production bundle includes `react/compiler-runtime`. Selection and resize still re-render under the React Compiler. Check how `test:components` builds Storybook.
  - If it does not use a production build, add the production check required by AGENTS.md "Rendering and performance".

**Unit tests** cover the pure helpers:

- range calculations;
- the APG key map;
- the aria index math.

## G2: cell editing

### Ownership boundary

The server stays authoritative. `@aster/grid` owns only the **edit session** (which cell is editing, how editing was entered, the column `header` for announcements, the baseline `previous` value when editing began, the live `draft` value, and live validation state) alongside its G1 view states (active cell, scroll position, and resize preview). Session transitions live in a pure reducer (`packages/grid/src/editing.ts`: discriminated events in, next session out), unit-tested exhaustively; React components only read state and dispatch events.

The caller owns row data, `canEdit` permissions, `onCommit` mutations, TanStack Query optimistic snapshots with rollback and settle-invalidation (plain field edits only), in-flight `pending` status, and server or conflict `error` messages.

Workflow `node` changes are server transitions rather than plain field edits and never appear in `GridColumn.edit`. Computed `risk` columns and standalone `link` columns stay read-only (`edit?: undefined`); an editable `rowHeader` title column whose `cell` renders `link` (or `text`) uses `edit: { kind: 'text', ... }`, keeping a click on the link text and `Enter` for opening the link while `F2`, printable keys, and the trailing `Pencil` affordance edit the title.

### Public API

`@aster/ui` owns the shared civil-day calendar representation (`CalendarDate`, `Weekday`, `WorkCalendar`, and `calendar.ts` helpers) and the standalone `DateRangePicker` label contract (`DateRangeLabels`). ISO strings (`YYYY-MM-DD`) exist only inside typed date input text and at domain adapter boundaries.

```ts
// Exported from @aster/ui
type CalendarDate = {
  readonly year: number
  readonly month: number
  readonly day: number
}

type WorkCalendar = {
  readonly isNonWorking: (date: CalendarDate) => boolean
}

type DateRangeLabels = {
  readonly startLabel: string
  readonly endLabel: string
  readonly placeholder: string
  readonly todayLabel: string
  readonly inRangeLabel: string
  readonly nonWorkingLabel: string
  readonly previousMonthLabel: string
  readonly nextMonthLabel: string
  readonly clearLabel: string
  readonly invalidDateText: string
  readonly invalidOrderText: string
}

// Exported from @aster/grid
type GridDateRangeValue = {
  readonly start?: CalendarDate | undefined
  readonly end?: CalendarDate | undefined
}

type GridOptionChoice = {
  readonly id: string
  readonly label: string
  readonly hue: OptionHue
  readonly variant?: 'subtle' | 'solid' | undefined
  readonly disabled?: boolean | undefined
}

type GridPerson = {
  readonly memberId: string
  readonly name: string
  readonly src?: string | undefined
  readonly agent?: boolean | undefined
}

// Structural match for @aster/platform CancellationSignal and browser AbortSignal,
// keeping @aster/grid and domains (lib: ['ES2023']) free of lib.dom declarations.
type SearchSignal = {
  readonly aborted: boolean
  addEventListener: (
    type: 'abort',
    listener: () => void,
    options?: { once: boolean },
  ) => void
  removeEventListener: (type: 'abort', listener: () => void) => void
}

type GridTextEdit<Row> = {
  readonly kind: 'text'
  readonly value: (row: Row) => string
  readonly maxLength?: number | undefined // positive integer (>= 1 UTF-16 code units)
  readonly placeholder?: string | undefined
  readonly validate?: ((value: string) => string | undefined) | undefined
}

type GridOptionsEdit<Row> =
  | {
      readonly kind: 'options'
      readonly choices: readonly GridOptionChoice[]
      readonly allowClear?: boolean | undefined
      readonly multiple?: false | undefined
      readonly value: (row: Row) => string | null
      readonly validate?:
        ((value: string | null) => string | undefined) | undefined
    }
  | {
      readonly kind: 'options'
      readonly choices: readonly GridOptionChoice[]
      readonly allowClear?: boolean | undefined
      readonly multiple: true
      readonly value: (row: Row) => readonly string[]
      readonly validate?:
        ((value: readonly string[]) => string | undefined) | undefined
    }

type GridPersonEdit<Row> =
  | {
      readonly kind: 'person'
      readonly search: (
        query: string,
        signal: SearchSignal,
      ) => Promise<readonly GridPerson[]>
      readonly resolve: (
        names: readonly string[],
        signal: SearchSignal,
      ) => Promise<ReadonlyMap<string, GridPerson>>
      readonly allowClear?: boolean | undefined
      readonly multiple?: false | undefined
      readonly value: (row: Row) => GridPerson | null
      readonly validate?:
        ((value: GridPerson | null) => string | undefined) | undefined
    }
  | {
      readonly kind: 'person'
      readonly search: (
        query: string,
        signal: SearchSignal,
      ) => Promise<readonly GridPerson[]>
      readonly resolve: (
        names: readonly string[],
        signal: SearchSignal,
      ) => Promise<ReadonlyMap<string, GridPerson>>
      readonly allowClear?: boolean | undefined
      readonly multiple: true
      readonly value: (row: Row) => readonly GridPerson[]
      readonly validate?:
        ((value: readonly GridPerson[]) => string | undefined) | undefined
    }

type GridDateRangeEdit<Row> = {
  readonly kind: 'dateRange'
  // One date, held as the start.
  readonly single?: boolean | undefined
  readonly value: (row: Row) => GridDateRangeValue
  readonly placeholder?: string | undefined
  readonly allowClear?: boolean | undefined
  readonly validate?:
    ((value: GridDateRangeValue) => string | undefined) | undefined
}

type GridColumnEdit<Row> =
  | GridTextEdit<Row>
  | GridOptionsEdit<Row>
  | GridPersonEdit<Row>
  | GridDateRangeEdit<Row>

type GridOptionsEditLabels = {
  readonly filterPlaceholder: string
  readonly emptyResultsText: string
  readonly clearLabel: string
  readonly removeLabel: (label: string) => string
}

type GridPersonEditLabels = {
  readonly filterPlaceholder: string
  readonly emptyResultsText: string
  readonly searchingText: string
  readonly searchErrorText: string
  readonly clearLabel: string
  readonly removeLabel: (name: string) => string
}

type GridEditLabels = {
  readonly options?: GridOptionsEditLabels | undefined
  readonly person?: GridPersonEditLabels | undefined
}

type GridDatesConfig = {
  readonly parse: (text: string) => GridDateRangeValue | undefined
  readonly locale: string // BCP 47 tag, e.g. 'zh-CN' or 'en'
  readonly weekStartsOn: 0 | 1 // 0 = Sunday (en), 1 = Monday (zh-CN)
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly labels: DateRangeLabels
}

// CellContent adds optional avatar image URLs and multi-person AvatarGroup rendering
// so read-mode cells match single and multiple 'person' editors.
type CellContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'options'
      options: readonly {
        label: string
        hue: OptionHue
        variant?: 'subtle' | 'solid'
      }[]
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | {
      kind: 'person'
      name: string
      memberId: string
      src?: string | undefined
      agent?: boolean | undefined
    }
  | {
      kind: 'people'
      people: readonly GridPerson[]
      label: string
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | { kind: 'date'; text: string }
  | { kind: 'node'; name: string; state: string; hue: OptionHue }
  | { kind: 'risk'; text: string; tone: 'destructive' | 'warning' }
  | { kind: 'link'; text: string; onOpen: () => void }
  | { kind: 'empty' }

type GridColumn<
  Row,
  Edit extends GridColumnEdit<Row> | undefined =
    GridColumnEdit<Row> | undefined,
> = {
  id: string
  header: string
  width: number
  minWidth: number
  maxWidth: number
  pinned?: 'start'
  rowHeader?: true
  align?: 'start' | 'end'
  sort?: 'ascending' | 'descending'
  cell: (row: Row) => CellContent
  edit?: Edit | undefined
}

type GridColumnWithoutDateRange<Row> = GridColumn<
  Row,
  Exclude<GridColumnEdit<Row>, GridDateRangeEdit<Row>>
>

type GridCellStatus = 'pending' | { readonly error: string } | undefined

type GridCellCommit =
  | {
      readonly kind: 'text'
      readonly rowId: string
      readonly columnId: string
      readonly value: string
      readonly previous: string
    }
  | {
      readonly kind: 'options-single'
      readonly rowId: string
      readonly columnId: string
      readonly value: string | null
      readonly previous: string | null
    }
  | {
      readonly kind: 'options-multiple'
      readonly rowId: string
      readonly columnId: string
      readonly value: readonly string[]
      readonly previous: readonly string[]
    }
  | {
      readonly kind: 'person-single'
      readonly rowId: string
      readonly columnId: string
      readonly value: GridPerson | null
      readonly previous: GridPerson | null
    }
  | {
      readonly kind: 'person-multiple'
      readonly rowId: string
      readonly columnId: string
      readonly value: readonly GridPerson[]
      readonly previous: readonly GridPerson[]
    }
  | {
      readonly kind: 'dateRange'
      readonly rowId: string
      readonly columnId: string
      readonly value: GridDateRangeValue
      readonly previous: GridDateRangeValue
    }

type GridCommitErrorContext<Row> = {
  readonly row: Row
  readonly rowId: string
  readonly columnId: string
  readonly header: string
  readonly error: string
}

type GridEditingProps<Row, Dates = GridDatesConfig> =
  | {
      readonly columns: readonly GridColumn<Row>[]
      readonly onCommit?: undefined
      readonly onSkip?: never
      readonly onUndo?: never
      readonly onRedo?: never
      readonly pasteLabels?: never
      readonly canEdit?: never
      readonly cellStatus?: never
      readonly pendingLabel?: never
      readonly formatCommitError?: never
      readonly editDiscardedText?: never
      readonly conflictHintText?: never
      readonly editLabels?: never
      readonly dates?: never
    }
  | ({
      readonly canEdit: (row: Row, columnId: string) => boolean
      readonly onCommit: (commit: GridCommit) => void | Promise<void>
      readonly onSkip: (skipped: GridSkipped) => void
      readonly onUndo: () => void
      readonly onRedo: () => void
      readonly pasteLabels: {
        readonly resolving: string
        readonly cancel: string
      }
      readonly cellStatus: (rowId: string, columnId: string) => GridCellStatus
      readonly pendingLabel: string
      readonly formatCommitError: (
        failure: GridCommitErrorContext<Row>,
      ) => string
      readonly editDiscardedText: (header: string) => string
      readonly conflictHintText?: string | undefined
      readonly editLabels?: GridEditLabels | undefined
    } & (
      | {
          readonly columns: readonly GridColumnWithoutDateRange<Row>[]
          readonly dates?: Dates | undefined
        }
      | {
          readonly columns: readonly GridColumn<Row>[]
          readonly dates: Dates
        }
    ))

type GridStandaloneEditingProps<Row> =
  | (Extract<GridEditingProps<Row>, { readonly onCommit?: undefined }> & {
      readonly resultKey?: string | undefined
      readonly layoutRevision?: string | number | undefined
    })
  | (Exclude<GridEditingProps<Row>, { readonly onCommit?: undefined }> & {
      readonly resultKey: string
      readonly layoutRevision: string | number
    })

type GridProps<Row> =
  | (Omit<GridCommonProps<Row>, 'columns'> &
      GridStandaloneEditingProps<Row> & {
        embedded?: undefined
        onRangeChange: (start: number, end: number) => void
      })
  | (Omit<GridCommonProps<Row>, 'columns'> &
      GridEditingProps<Row> & {
        readonly resultKey: string
        readonly layoutRevision: string | number
        embedded: GridEmbeddedConfig
        onRangeChange?: never
      })

// In @aster/timeline: Timeline owns rowCount, embedded, onRangeChange, resultKey,
// layoutRevision, formatCount, and dates.{today, calendar}.
type TimelineGridDatesConfig = Omit<GridDatesConfig, 'today' | 'calendar'>

type TimelineGridConfig<Row> = Omit<
  GridCommonProps<Row>,
  'columns' | 'rowCount' | 'formatCount'
> &
  GridEditingProps<Row, TimelineGridDatesConfig>
```

- **Grid-level calendar and picker labels.** Calendar configuration (`dates`) and generic picker copy (`editLabels`, grouped by `'options'` and `'person'`) live once on the grid rather than repeating per column. Per-column `edit` descriptors carry only data and per-field rules (`value`, `choices`, `search`, `validate`, `maxLength`, `placeholder`, and `allowClear`). `dates` is encoded in the TypeScript union whenever `columns` can include a `dateRange` editor, and `Grid` also asserts at runtime (`GRID_DATES_CONFIG` and `GRID_EDIT_LABELS`, covered by unit tests) that an editable grid mounting a `dateRange`, `options`, or `person` column supplies `dates`, `editLabels.options`, or `editLabels.person`.
- **Single prop owner in embedded `Timeline` mode.** `resultKey`, `layoutRevision`, `rowCount`, `formatCount`, `onRangeChange`, `embedded`, and `today` / `calendar` each have one owner. When `Grid` runs inside `Timeline`, `TimelineGridConfig<Row>` omits all of them (`TimelineGridDatesConfig` omits `today` and `calendar`), and `Timeline` passes its own values down to `<Grid>`. `grid.label` (the leading table's distinct `aria-label` beside the timeline pane) and `grid.emptyText` (the cell-level placeholder for `{ kind: 'empty' }` cells, separate from `TimelineFrame`'s zero-row empty state) keep distinct per-widget meanings and stay on `TimelineGridConfig`.

### Editors, permissions and commit semantics

1. **Editors (`GridColumn.edit?`).**
   - **`text`:** Single-line `<BaseInput>` inside the cell, keeping `--row-h`. Enforces optional positive UTF-16 `maxLength` (`>= 1`) and runs `validate(value)` on every edit and before commit.
   - **`options`:** Anchored Base UI `Combobox` popup portaled into `Scope` `host` (`z-popover`), displaying `Tag` choices (`hue`, optional `variant`) with client-side substring filtering over `label` and copy from `editLabels.options`. Single mode (`multiple?: false`) selects one `id` (or `null` via `clearLabel` when `allowClear: true`) and commits on pick; multiple mode (`multiple: true`) toggles an ordered `readonly string[]` draft with removable `Tag` chips (`removeLabel(label)`) and optional clear (`allowClear: true`), committing when the popup closes. A disabled choice cannot be picked, but one picked earlier can still be removed from a multiple value.
   - **`person`:** Anchored Base UI `Combobox` popup with caller-driven async `search(query, signal)` and copy from `editLabels.person`. Renders `Avatar` (`memberId`, `name`, `src`) for people and `AgentAvatar` when `agent === true` (never a person tint). Each query change, close, or `resultKey` reset aborts the previous `SearchSignal` and drops stale generations. Non-abort rejections show `editLabels.person.searchErrorText` inline inside the popup without closing the session. Equality and deduplication use `memberId`; single mode commits on pick (or `null` when `allowClear: true`), and multiple mode commits on popup close. Earlier matches stay in place while a search runs, and a `Spinner` inside the filter reports progress, so the list never moves.
   - **Filtering in both pickers:** Typing highlights the first match. While a filter is typed, `Enter` picks the highlighted match, or else the first enabled one, and does nothing when there is no match or a search is still running, so it never picks an earlier result or silently closes the popup.
   - **`dateRange`:** Standalone `DateRangePicker` in `@aster/ui`, anchored to the cell as a non-modal dialog (`role="dialog"`, labelled by `column.header`) in `Scope` `host` (`z-popover`), driven by grid-level `dates` (`locale`, `weekStartsOn`, `today`, `calendar: WorkCalendar`, `labels: DateRangeLabels`, sharing `DateRangeLabels` between standalone `DateRangePicker` and `Grid`). Renders `Start` and `End` date inputs (`YYYY-MM-DD`, either side optional, placeholder `edit.placeholder ?? dates.labels.placeholder`, formatted with `formatCalendarDate` and parsed with `parseCalendarDate`) above the shared civil-day calendar grid (`calendar.ts` in `@aster/ui`, `0000`–`9999`, zero `Date` time-zone math) formatted with `Intl.DateTimeFormat(locale, { ..., timeZone: 'UTC' })`, `weekStartsOn`, `today`, and `calendar.isNonWorking`. Built-in validation checks `parseCalendarDate` validity (`labels.invalidDateText`) and `compareDates(start, end) <= 0` when both sides are present (`labels.invalidOrderText`) before calling `validate?.(value)`.
2. **Permission (`canEdit(row, columnId)`).**
   - A body data cell (`columnIndex >= 1`) on a loaded `item` row is editable iff `props.onCommit !== undefined`, `column.edit !== undefined`, and `props.canEdit(display.row, column.id) === true`.
   - Every non-editable loaded body data cell sets `aria-readonly="true"` on its `<td>` or row-header `<th>` and renders zero edit cursor or hover/active affordance. Editable cells omit `aria-readonly`.
   - Leading selection cells (`columnIndex === 0`), header cells (`row === -1`), `group` rows, and unloaded skeleton rows are never editable.
3. **Commit (`onCommit`), optimistic timing and status (`cellStatus`).**
   - `previous` is captured from `column.edit.value(row)` at the instant editing starts and remains frozen for server-side conflict detection.
   - **No-op elision:** When the validated `draft` equals `previous` (`Object.is` for scalars, ordered element equality for `options-multiple` and `person-multiple` by `id` / `memberId`, and matching `CalendarDate` endpoints via `compareDates` — or both `undefined` — for `dateRange`), editing exits cleanly without invoking `onCommit`.
   - **Single state owner:** On a valid, changed commit, the grid closes the edit session immediately and calls `onCommit({ origin: 'edit', cells: [commit] })`. If `onCommit` returns a `Promise`, the grid attaches `.catch(() => undefined)` only to prevent unhandled rejections; `@aster/grid` never awaits the promise or maintains internal pending/error flags.
   - **Optimistic timing:** The caller must apply the optimistic value within the same task as `onCommit` (TanStack Query `onMutate` qualifies), so the cell never paints an intermediate frame of the old value after the editor closes. A browser test asserts no intermediate frame.
   - Post-commit status flows exclusively from `cellStatus(rowId, columnId)`:
     - `'pending'`: sets `aria-busy="true"` on the cell and blocks re-entering edit mode on that `(rowId, columnId)` until settled;
     - `{ error }`: sets `aria-invalid="true"` on the cell, surfaces `error` via the cell's `GridHint` tooltip and polite live region, and keeps the cell editable so the user can retry;
     - `undefined`: normal settled cell.

### Edit session state machine

The grid operates in two modes per the W3C APG Data Grid pattern: **navigation mode** (`editSession.status === 'idle'`) and **editing mode** (`editSession.status === 'editing'`). Navigation focus always stays on the `<table>`; there is no persistent hidden input. All session transitions are implemented in the pure reducer `packages/grid/src/editing.ts`.

#### Entry transitions (navigation mode → editing mode)

| Trigger                                                                                                                                             | Condition                                                                | Action                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Enter` on a non-`rowHeader` cell                                                                                                                   | Editable cell, `cellStatus !== 'pending'`                                | Reveal cell on both axes; snapshot `previous = edit.value(row)` and `draft = previous`; enter editing mode (`text` pre-selects existing text; `options` and `person` open popup; `dateRange` opens dialog with `Start` focused and pre-selected).                |
| `Enter` on a `rowHeader` (title) cell                                                                                                               | Any `rowHeader` cell (editable or read-only)                             | Preserves G1 meaning: open `link` (including a linked parent), or toggle a non-link expandable title. Title editing uses `F2`, a printable key, or the trailing `Pencil` glyph.                                                                                  |
| `F2` on a body cell (`activeRow >= 0`)                                                                                                              | Editable data cell (`activeColumn >= 1`, `cellStatus !== 'pending'`)     | Reveal cell on both axes; snapshot `previous` and `draft`; enter editing mode (`text` pre-selects existing text; pickers open popup). On any read-only body cell, selection cell (`activeColumn === 0`), or read-only grid, `F2` is a no-op.                     |
| `F2` on a header cell (`activeRow === -1`)                                                                                                          | Column resize available                                                  | G1 header resize: reveal trailing column edge and focus `ResizeHandle` (or the title separator from the selection header).                                                                                                                                       |
| Click on an already-active cell (excluding `GridToggle` and linked `rowHeader` title text)                                                          | Editable cell, `wasActive` at `pointerdown`, `cellStatus !== 'pending'`  | Record whether `(row, column)` was already active at `pointerdown` (never infer from `PointerEvent.detail`, which W3C Pointer Events Level 3 fixes at `0` on `pointerdown`). Enters editing on click; double-clicking an inactive cell activates, then edits it. |
| First click on trailing affordance (`ChevronDown` on `options`/`person`, `Calendar` on `dateRange`, `Pencil` on editable `rowHeader` titles)        | Editable cell, `cellStatus !== 'pending'`                                | Decorative glyph (`aria-hidden="true"`, `>= 24 × 24` CSS px hit target handled by the cell, no separate button or tab stop). Activates the cell if needed, reveals it, and opens the editor on the first click (providing the pointer path for linked titles).   |
| Printable key (`key.length === 1`, no `Ctrl`/`Meta`/`Alt`, `key !== ' '`, `!isComposing`, `key !== 'Process'`, `key !== 'Dead'`, `keyCode !== 229`) | Editable `text` cell (including `rowHeader`), `cellStatus !== 'pending'` | `preventDefault()`; reveal cell on both axes; snapshot `previous = edit.value(row)`, set `draft = maxLength !== undefined ? key.slice(0, maxLength) : key`, and place the caret at the end.                                                                      |
| Printable key (same guard)                                                                                                                          | Editable `options` or `person` cell, `cellStatus !== 'pending'`          | `preventDefault()`; reveal cell on both axes; snapshot `previous = edit.value(row)` and `draft = previous`; open the picker popup with `key` as the initial filter query and caret at the end. (`dateRange` cells ignore printable keys in navigation mode.)     |

IME compositions cannot begin on `<table role="grid" | "treegrid">` because browsers disable the OS IME on non-editable focus targets (`TEXT_INPUT_TYPE_NONE`). Any IME composition key reaching the table (`key === 'Process'`, `keyCode === 229`, or `isComposing === true`) is ignored; IME users enter editing via `Enter` (on non-title cells), `F2`, a click on the active cell, or the trailing affordance, where existing text is pre-selected for single-stroke replacement.

#### Active editing transitions

| Trigger                                                                         | Valid draft (`error === undefined`)                                                                                                                                                                                                                                                                                                                                                                                             | Invalid draft (`error !== undefined`)                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input / selection change                                                        | Update `draft` and re-evaluate validation immediately. Single-select `options` and `person` commit immediately on pick (or clear) and restore focus to `<table>` on the same cell; multi-select `options` and `person` update `draft` while keeping the popup open; `dateRange` updates `draft` from typed `YYYY-MM-DD` inputs or calendar picks.                                                                               | Update `draft`; set `aria-invalid="true"` and expose the error message via `aria-describedby`.                                                                                                                                                       |
| `Enter` (only when `!composing && !nativeEvent.isComposing && keyCode !== 229`) | Commit if changed, exit to navigation mode on the same `(row, column)`, and restore focus to `<table>`. (Inside the `dateRange` calendar grid, `Enter` on the `'start'` side sets `start` and switches the active side to `'end'`; `Enter` on `'end'` sets `end` and commits when valid, while `Space` or pointer click picks without closing.)                                                                                 | Keep editor open and focused; do not commit.                                                                                                                                                                                                         |
| `Escape` — `text`, `dateRange`, and single-select `options` / `person`          | If an inner IME composition is active, the OS cancels composition first; otherwise discard `draft` (single pickers commit on pick, so `Escape` is a plain close), exit to navigation mode on the same cell, and restore focus to `<table>`.                                                                                                                                                                                     | Discard `draft` and validation error, exit to navigation mode on the same cell, and restore focus to `<table>`.                                                                                                                                      |
| `Escape` — multi-select `options` and `person` (`multiple: true`)               | Multi-select toggles are the user's intent: closing the popup for any reason, `Escape` included, commits `draft` if changed, exits to navigation mode on the same cell, and restores focus to `<table>` (after any active inner IME composition cancels).                                                                                                                                                                       | Never commit an invalid draft and never trap the keyboard: discard `draft`, announce `editDiscardedText(session.header)` when it differed from `previous`, exit to navigation mode on the same cell, and restore focus to `<table>`.                 |
| `Tab` / `Shift+Tab` (or boundary `Tab` / `Shift+Tab` out of `dateRange`)        | `preventDefault()`; commit if changed, exit to navigation mode, restore focus to `<table>`, move `(activeRow, activeColumn)` one column right (`Tab`) or one column left (`Shift+Tab`) to **any** cell in the same row (editable or read-only, staying put at the row's start `0` or end `columnCount - 1`), and reveal it without auto-opening the next editor. The next `Tab` in navigation mode leaves the grid per W3C APG. | `preventDefault()`; keep editor open and focused on the invalid control. (Inside `dateRange`, internal `Tab` / `Shift+Tab` between popup controls continues to move freely so the user can fix either input or press `Clear`; only exit is blocked.) |
| Pointer down on another cell inside the same grid                               | Commit if changed (including multi-select `options` and `person`), close editor, activate clicked cell, and focus `<table>`.                                                                                                                                                                                                                                                                                                    | Keep editor open on `(editRowIndex, editColumnIndex)` with `aria-invalid="true"` and refocus the editor.                                                                                                                                             |
| Pointer down outside the grid                                                   | Commit if changed (including multi-select `options` and `person`) and close editor without stealing focus from the external target.                                                                                                                                                                                                                                                                                             | **Never steal focus back.** Keep the edit session and its error visible and open, unfocused. When focus re-enters the grid (via `Tab` or a click on the table), reveal `(editRowIndex, editColumnIndex)` and move focus into the editor.             |

During composition the draft mirrors the input exactly. At composition end the text editor applies the UTF-16 length limit without splitting a surrogate pair, then validates the draft. The `Enter` commit guard tracks `compositionstart` and `compositionend` in React state (`composing`) alongside `event.nativeEvent.isComposing` and `keyCode === 229`, handling WebKit's `compositionend`-before-`keydown` event order as well as Chromium and Firefox.

#### Date range popup focus model (`DateRangePicker` in `@aster/ui`)

Arrow keys inside a text input move the text caret, so they never simultaneously drive the calendar grid:

1. **Non-modal dialog:** The popup is a non-modal dialog anchored to the cell (`role="dialog"`, no `aria-modal`, labelled by the column header). Entry places focus in `Start` with existing text selected.
2. **Popup tab order:** `Start` input → `End` input → previous month button → next month button → calendar month grid (`role="grid"`, **one roving tab stop** on the focused day button) → `Clear` button (omitted when `allowClear === false`).
3. **Jumping from input to calendar:** Pressing `Alt+ArrowDown` in either `Start` or `End` moves focus into the calendar grid's roving day stop, following the W3C APG combobox/date-picker convention.
4. **Calendar grid keys:** `ArrowLeft` / `ArrowRight` (±1 day), `ArrowUp` / `ArrowDown` (±1 week), `Home` / `End` (week start/end per `weekStartsOn`), and `PageUp` / `PageDown` (previous/next month; with `Shift`, previous/next year) act **only** while the calendar grid holds focus.
5. **Side selection flow:** Focusing `Start` or `End` sets the active side being edited. Entering the calendar grid directly defaults to `Start`. Picking a day writes that `CalendarDate` to the active side and advances `Start` → `End` (`Start` then `End` is the default flow).
6. **Boundary `Tab` and `Shift+Tab`:** Pressing `Tab` past the last popup control (`Clear`, or the calendar grid when `allowClear === false`) commits if changed, exits to navigation mode on `<table>`, and moves one cell right. Pressing `Shift+Tab` before `Start` commits if changed, exits to navigation mode on `<table>`, and moves one cell left.

The calendar grid names the month and announces changes politely. Each weekday has a full column name. Day names include the full localized date and any applicable start, end, in-range, today and non-working labels. Both endpoints expose `aria-selected`. Clear remains focusable when disabled so the tab sequence stays stable.

#### Asynchronous data, scroll and layout disruptions while editing

1. **Row data changes underneath (server push / SSE patch on the same `rowId`):**
   - First re-check `canEdit(nextRow, columnId)`. If permission became `false`, immediately cancel the edit session without committing, mark the cell `aria-readonly="true"`, announce `editDiscardedText(session.header)` if `draft` differed from `previous`, and restore focus to `<table>` if focus was inside the editor.
   - Otherwise read `nextUnderlying = column.edit.value(nextRow)`:
     - If `nextUnderlying` equals `previous` (an unrelated column on the row updated), do nothing.
     - If `nextUnderlying` differs from `previous` and the user has **not** modified the draft yet (`draft` still equals `previous` and no unparsed `dateRange` input is dirty), adopt `nextUnderlying` as both `previous` and `draft` and re-validate.
     - If `nextUnderlying` differs from `previous` and the user **has** modified `draft`, preserve **both** the user's `draft` and the original `previous` baseline (never overwrite `previous` with `nextUnderlying`, so `onCommit` still submits the baseline the user edited against for `409 stale_revision` conflict detection) and flag `underlyingChanged = true` (displaying `conflictHintText` inline when supplied).
2. **Editing row or column scrolls out of the window:**
   - Because `activeRow` and `activeColumn` stay locked to `(editRowIndex, editColumnIndex)` throughout the session, `mountedIndices` on both the vertical row virtualizer and the horizontal unpinned-column virtualizer retains the editing `<tr>` (at `--row-y`) and `<td>`/`<th>` (via `GridSpacer` `--spacer-width` / `--grid-x`) in the DOM. The editor never unmounts, and `draft`, caret selection, IME state, and in-flight `person.search` calls remain intact.
   - Inline `text` `<BaseInput>` scrolls and clips natively beneath sticky `thead` and pinned columns (`z-sticky`).
   - Anchored popups (`options`, `person`, `dateRange`) track the cell via Base UI `Positioner` inside a measured unobstructed data boundary probe (below sticky `thead`, and inline-end of `pinnedWidth` for unpinned cells). When the cell is completely occluded behind sticky `thead`, behind `pinnedWidth`, or outside the scrollport (`data-anchor-hidden` / occlusion check), the popup hides (`opacity-0 pointer-events-none`, because `invisible` would drop focus from the filter) without unmounting or losing focus. Any key press inside the focused editor immediately jumps `(editRowIndex, editColumnIndex)` back into the unobstructed viewport (`'auto'`).
3. **`resultKey` or `layoutRevision` changes:**
   - **`resultKey` changes** (new filter, sort, grouping, query, or principal): cancel and discard the edit session immediately without calling `onCommit`, abort any active `SearchSignal`, announce `editDiscardedText(session.header)` if `draft` differed from `previous` (silent when unmodified), and restore focus to `<table>` if the editor held focus.
   - **`layoutRevision` changes with the same `resultKey`** (group/tree toggle or server row insertion/removal shifted display indices): resolve `rowId` across loaded rows (checking `getRow(editRowIndex)` first, then loaded indices) and `columnId` across `columns`. If found and still editable, keep the edit session and `draft` alive at `(nextRowIndex, nextColumnIndex)` and apply rule 1. If `columnId` was removed (or lost `edit`), cancel without committing, abort any active `SearchSignal`, announce `editDiscardedText(session.header)` if `draft` differed from `previous`, and restore focus to `<table>` if the editor held focus. If `rowId` is absent, apply rule 4.
4. **Editing row disappears from the result** (deleted, filtered out, collapsed under a group/tree parent, moved to an unloaded window, or `rowCount === 0`):
   - Cancel and discard the edit session immediately **without** calling `onCommit`, abort any active `SearchSignal`, announce `editDiscardedText(session.header)` if `draft` differed from `previous` (silent when unmodified), clamp `(activeRow, activeColumn)` to `rowCount <= 0 ? -1 : Math.min(editRowIndex, rowCount - 1)`, and restore focus to `<table>` if focus was inside the unmounting editor so focus never drops to `document.body`.

### Focus model and live announcements

- **Navigation mode:** `<table role="grid" | "treegrid" tabIndex={0}>` holds DOM focus and exposes `aria-activedescendant={id(activeRow, activeColumn)}`. All internal triggers keep `tabIndex={-1}` (single tab stop).
- **Editing mode:** `aria-activedescendant` on `<table>` is set to `undefined` while real DOM focus moves into the editor control inside or anchored to the `gridcell` (`{ preventScroll: true }` after virtualizer reveal), preventing duplicate container + control announcements in screen readers. If an invalid draft loses focus to a pointer press outside the grid, the session stays open and unfocused; when focus later re-enters the grid (by `Tab` onto `<table>` or a click on the table), `(editRowIndex, editColumnIndex)` is revealed and focus moves straight into the open editor.
- **Exit:** Keyboard exit (`Enter`, `Tab`/`Shift+Tab`, `Escape`), single-select pick, or external session cancellation while focus is inside the editor restores focus to `<table>` (`{ preventScroll: true }`) and re-binds `aria-activedescendant` to `id(activeRow, activeColumn)`. Pointer presses outside the grid never steal focus back, whether the draft was valid or invalid. Switching windows or tabs leaves the draft open if the input remains its document's active element. Only a real focus departure triggers the outside-press behavior.
- **Polite live announcements (`<output className="sr-only">`):** `GridFrame` mounts one visually hidden `<output className="sr-only">` (implicit polite `role="status"`), announcing three events:
  1. **Async commit failures:** Whenever `cellStatus(rowId, columnId)` transitions to `{ error }` for a distinct `(rowId, columnId, error)` tuple, `<output>` renders `formatCommitError({ row, rowId, columnId, header, error })` so rollback errors are announced even after the user has moved on to another cell.
  2. **External draft cancellations:** Whenever an external change (`resultKey` replacement, lost row, lost `canEdit` permission, or removed column) cancels an open session whose `draft` differs from `previous` (including dirty unparsed input in `dateRange`), `<output>` renders `editDiscardedText(header)`. Unmodified sessions cancel silently.
  3. **Invalid multi-select exits:** When `Escape` closes a multi-select popup whose changed draft is invalid, `<output>` renders `editDiscardedText(header)`, because `Escape` otherwise keeps multi-select toggles.

### Visuals, tokens and contrast pairs

Data surfaces stay instant: **zero transitions and zero animations** on `GridRow`, `GridCell`, inline `text` inputs, hover/active cell affordances, pending markers, or error outlines (`dataSurfaceBan` in `tooling/check-ui-policy/classes.mjs`). Floating popups (`options`, `person`, `dateRange`, and the `text` validation banner) portal into `Scope` `host` at `z-popover` and use the standard overlay enter/exit tokens (`duration-base ease-enter` / `duration-fast ease-exit`, opacity-only under `prefers-reduced-motion`).

| State / part                         | Visual treatment (all semantic / component tokens)                                                                                                                                                                                                                                                                                                                                                                                      | Verified contrast                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Active cell (navigation)             | 2 px inset `outline-ring` (`outline-2 -outline-offset-2 outline-ring`; `primary` in dark mode reaches only `2.85:1` on `table-row-selected`, whereas `ring` passes across all row surfaces).                                                                                                                                                                                                                                            | `ring` on `fields` & `rows`: `5.03`–`5.48:1` light, `6.85`–`7.70:1` dark (≥ 3:1 in `contrast.json`).               |
| Read-only cell (`aria-readonly`)     | Inherits row fill (`card` / `table-row-hover` / `table-row-selected`), `cursor-default`, no trailing glyph or hover border.                                                                                                                                                                                                                                                                                                             | `foreground` / `muted-foreground` on `fields` & `rows` ≥ 4.5:1.                                                    |
| Editable cell (hover / active)       | Non-title `text`: `cursor-text`, no trailing glyph. Editable `rowHeader` title: decorative trailing `Pencil` (`xs`, `faint-foreground`, `aria-hidden="true"`, `cursor-pointer` on its `>= 24 × 24` CSS px hit target). `options` and `person`: `cursor-pointer` plus trailing `ChevronDown`. `dateRange`: `cursor-pointer` plus trailing `Calendar`. Trailing glyphs use `can-hover` hover visibility and are always shown when active. | `faint-foreground` on `fields` & `rows`: `4.45`–`4.85:1` light, `3.23`–`3.64:1` dark (≥ 3:1).                      |
| Editing cell frame (`data-editing`)  | Opaque `bg-card` fill at fixed `--row-h` with 2 px inset `outline-ring`. Inline `text` `<BaseInput>` fills the cell width (`text-body text-card-foreground placeholder:text-placeholder`).                                                                                                                                                                                                                                              | `ring` on `card`: `5.48:1` light, `7.70:1` dark; `placeholder` on `card`: `4.85:1` light, `5.19:1` dark.           |
| Invalid open editor (`aria-invalid`) | Frame switches to 2 px inset `outline-invalid`. Popup editors render `<ErrorMessage>` (`text-caption font-medium text-destructive-text`) in the popup; inline `text` anchors a non-interactive `bg-destructive-subtle text-destructive-text shadow-overlay rounded-xs px-2 py-1 text-caption font-medium` status popup at `z-popover` so `--row-h` never grows.                                                                         | `invalid` on `fields` & `rows` ≥ 5.22:1 light, ≥ 7.97:1 dark; `destructive-text` on `destructive-subtle` ≥ 6.04:1. |
| Pending cell (`'pending'`)           | Optimistic value rendered in `text-muted-foreground` with `aria-busy="true"`, a static trailing `size-1.5 rounded-full bg-info-text` dot (`aria-hidden="true"`), and `<span className="sr-only">{pendingLabel}</span>`. No spinner or pulse.                                                                                                                                                                                            | `muted-foreground` on `fields` & `rows` ≥ 5.56:1; `info-text` on `fields` & `rows` ≥ 6.91:1 (≥ 3:1).               |
| Commit error cell (`{ error }`)      | Rolled-back value with `aria-invalid="true"`, 2 px inset `outline-invalid`, and a trailing non-color `destructive-text` indicator mark (`!`/`CircleAlert` `xs`), with full `error` text in `GridHint` on hover/active focus.                                                                                                                                                                                                            | `invalid` on `fields` & `rows` ≥ 5.22:1; `destructive-text` on `fields` & `rows` ≥ 6.54:1 (≥ 4.5:1).               |

#### Token and contrast additions

Existing `destructive` (`{primitive.red.dark.9}` = `#c4282d`) reaches only `2.90:1` on `table-row-hover`, `2.79:1` on `table-row-selected`, and `2.83:1` on `popover` in dark mode, below WCAG 1.4.11 (3:1) for control boundaries. Add one semantic line role under `docs/design-system.md` §2 **Lines** (mirroring `ring` = `violet.light.9` / `violet.dark.11`, and migrating `Input`'s `aria-invalid` border to it):

- **`semantic.color.invalid`**:
  - Light: `{primitive.red.light.9}` (`#c4282d`) — contrast `5.36:1` on `background`, `5.69:1` on `card` and `popover`, `5.50:1` on `sunken`, `5.22:1` on `table-row-hover`, `5.23:1` on `table-row-selected`.
  - Dark: `{primitive.red.dark.11}` (`#ff9f9f`) — contrast `9.34:1` on `background`, `8.97:1` on `card`, `8.23:1` on `popover`, `8.42:1` on `sunken`, `8.42:1` on `table-row-hover`, `7.97:1` on `table-row-selected`.
- **`packages/tokens/src/contrast.json` additions** (threshold `3`, with failing mutations in `packages/tokens/fixtures.mjs`):
  - `control.on.invalid`: `["fields", "rows"]`
  - `control.states.gridEditingOutline`: `["ring", "fields", "rows"]`
  - `control.states.gridInvalidOutline`: `["invalid", "fields", "rows"]`
  - `control.states.gridPendingDot`: `["info-text", "fields", "rows"]`

#### Shared calendar and gate capabilities

1. **Shared calendar in `@aster/ui`:** Move `packages/timeline/src/calendar.ts` and `TimelineCalendar` (renamed `WorkCalendar`) into `packages/ui/src/calendar.ts`, exported from `@aster/ui` with **no** re-export shim in `@aster/timeline`. Update all `@aster/timeline`, `@aster/grid`, Storybook, and test imports directly so `@aster/ui`, `@aster/grid`, and `@aster/timeline` share one calendar implementation without changing `tooling/deps/policy.mjs`.
2. **Owner-scoped DOM and cancellation grants (`tooling/conflicts/host.mjs`):** `React.KeyboardEvent` does not redeclare `isComposing`, so `event.nativeEvent.isComposing` resolves to `KeyboardEvent.isComposing` in `lib.dom.d.ts` (`ARCH-DOM`), and pre-selecting existing text on entry uses `HTMLInputElement.select`. Grant owner-scoped `KeyboardEvent.isComposing`, `HTMLInputElement.select`, `Node.ownerDocument` and `Document.activeElement` to `packages/ui/src/grid-editor.tsx` in G2a, and add the file-scoped `AbortController` grant (matching `packages/platform/src/index.ts`) in G2b when `person.search` cancellation lands, each with passing and failing fixtures.

### G2 delivery

Ship G2 in three single-purpose pull requests:

- **G2a:** `invalid` token and `ring` active-cell outline (including `Input` invalid border migration and updated baselines), `calendar.ts` and `WorkCalendar` move to `@aster/ui`, owner-scoped gate grants (`KeyboardEvent.isComposing`, `HTMLInputElement.select`, `Node.ownerDocument`, `Document.activeElement`) with fixtures, the pure edit-session reducer (`packages/grid/src/editing.ts`) with exhaustive unit tests, entry and exit transitions, focus model, `text` editor (including `rowHeader` trailing `Pencil`), pending/error `cellStatus` rendering, `<output>` live announcements, stories with a mock async commit (configurable latency and failure injection), no-intermediate-frame optimistic commit timing proof, browser tests across Chromium, Firefox and WebKit, and the Chromium CDP `Input.imeSetComposition` + `Input.insertText` composition test.
- **G2b:** `options` and `person` single/multi-select pickers (including printable-key initial filter query, multi-select commit-on-close, the owner-scoped `AbortController` grant with fixtures, and async `SearchSignal` cancellation) plus the unobstructed data positioning boundary and occlusion handling.
- **G2c:** standalone APG `DateRangePicker` in `@aster/ui` and the grid `dateRange` editor (including embedded `Timeline` shared `today` and `calendar` wiring).

The Editable story models an update to the first milestone, a result replacement, first-row removal and permission loss. Change `serverChange` in the story controls to deliver an update while typing. The interaction examples dispatch the same updates without moving focus. Clicking a button directly moves focus outside the editor and follows the usual blur rules. State screenshots cover the active title with pending and failed cells, the invalid editor with its polite message, and a dirty editor with a conflict hint in light comfortable zh-CN and dark compact en.

### Known limits (G2)

- **CJK / IME type-to-edit from navigation mode:** Navigation focus stays on `<table role="grid" | "treegrid">` with no persistent hidden `<input>`, and browsers disable the OS IME on a non-editable focus target (`TEXT_INPUT_TYPE_NONE`). Chinese, Japanese, and Korean IME users start editing with `Enter` (on non-title cells), `F2`, a click on the active cell, or the trailing affordance; existing text is pre-selected.
- **OS IME verification boundary:** Real OS IME candidate-window behavior across macOS, Windows, and Linux stays a manual release check. Automated CI covers synthetic DOM composition events, `composing` / `isComposing` / `keyCode === 229` `Enter` guards across all three engines, and real Chromium Blink composition lifecycles via CDP `Input.imeSetComposition` and `Input.insertText`.

## G3: ranges, clipboard and undo

G3 works on many cells at once. It ships in three pull requests:

- **G3a:** cell ranges and copying, in read-only grids too.
- **G3b:** clearing, cutting, pasting, filling, and undo.
- **G3c:** selecting every row of the result, `Shift`-click on row checkboxes, and the bulk action bar.

### Backend requirements

- **Write many cells in one request.** Each row has its own values and its own revision. The request succeeds or fails as a whole and names the cause for each refused cell. One request covers at least 500 rows.
- **Resolve names.** Find people by a list of exact names in one request, so that pasted text can become people.
- **Act on a whole result.** Every bulk endpoint takes a list of ids, or a result token with exceptions. The token names one query at one point in time, so that rows added later are not touched.
- **Run large actions as a job** with progress, an outcome for each refused row, and a way to cancel.
- **List the ids of an interval** of a result without the rows themselves.

### Ranges (G3a)

A range is a rectangle of cells between two corners. The **anchor** is the active cell. The **far corner** moves.

- **Loaded rows only.** A range never contains a row that is not loaded. Extending stops at the last loaded row and scrolls there, which loads more rows. So copying and writing never wait for data. A range covers at most 500 display rows, including groups. Only item rows count in announcements and clipboard data. Returning to the anchor collapses the range.
- **Group rows** inside a range are skipped by every action. The selection column is never part of a range.
- **Pointer.** Dragging from one cell into another selects a range, with mouse and pen only. `Shift`-click moves the far corner. Near an edge of the data area the grid scrolls, faster closer to the edge. Touch scrolls the grid.
- **Links** open on click and no longer on pointer-down, so that a drag can start on their text. A press that became a range opens nothing and starts no editor.
- **Several cells, one active cell.** `Enter`, `F2` and typing edit the active cell and collapse the range. Moving without `Shift` collapses it too.
- **Changes underneath.** The corners are remembered by row and column id. The range collapses to the active cell when a corner is gone, when a row inside is no longer loaded, or when `resultKey` changes.

| Key                                | Action                                                     |
| ---------------------------------- | ---------------------------------------------------------- |
| `Shift` + arrow                    | Move the far corner by one cell                            |
| `Shift` + `Home` or `End`          | Move it to the first or last column                        |
| `Shift` + `Page Up` or `Page Down` | Move it by the visible row count                           |
| `Ctrl` + `Shift` + arrow           | Move it to the last loaded row or the last column that way |
| `Escape`                           | Collapse the range                                         |
| `Ctrl` + `C`                       | Copy the range, or the active cell                         |

`Ctrl` stands for `Cmd` on macOS. `Shift` + `Space` still selects the row. On a tree row header, `Shift` + `Left` and `Right` move the far corner and never collapse or expand.

**Look.** Cells of a range use the `selected` fill, also in selected rows. The cells at the edges draw a 1 px `ring` outline across pinned columns and windows. It closes above and below each group. In light mode `ring` matches `primary`. In dark mode `primary` falls below 3:1 against selected rows. The active cell keeps its own fill and its 2 px `ring` outline. Nothing is animated.

**Hints.** Hide active and hover hints while the range contains more than one cell. Hints can open again after the range collapses.

**Screen readers.** Cells in a range have `aria-selected="true"`. The size is announced once the range has stopped changing for 400 ms. Collapsing the range cancels any pending announcement and clears the live region silently.

### Copying (G3a)

```ts
// GridColumn
readonly copyText?: ((row: Row) => string) | undefined // what other programs get

// GridCommonProps
readonly rangeLabels: {
  readonly selected: (rows: number, columns: number) => string
  readonly copied: (cells: number) => string
}
```

- **Text.** `copyText` defaults to the visible text of the cell: labels and names joined with a comma and a space, and nothing for an empty cell.
- **Three formats** go to the clipboard at once:
  - `text/plain`: tab-separated lines with CRLF between rows and no final line break. A cell that contains a tab, a line break or a quote is quoted as spreadsheets do it.
  - `text/html`: a plain table, with all text escaped.
  - `application/x-aster-cells+json`: kind and value of every cell, so that a paste inside Aster keeps option and member ids. The document contains `version: 1`, `columns` (commit kinds in display order) and `rows` (arrays of cells). Each cell carries `text` and its typed edit `value`. Columns without `edit` have kind `text` and carry only the cell text.
- **Events.** Use the `copy`, `cut` and `paste` events, which need no permission prompt. Never use `navigator.clipboard`. When the page has a text selection, Chromium and Firefox send these events to the selected node or to `body`, not to the focused table. So listen on the document, and act only while the table itself has focus. An open editor keeps the browser's own copy and paste.
- `copied` is announced. The range stays as it is.

### Writing (G3b)

The grid calls `onCommit` once for a single edit or a batch.

```ts
type GridCommit = {
  readonly origin: 'edit' | 'clear' | 'cut' | 'paste' | 'fill'
  readonly cells: readonly [GridCellCommit, ...GridCellCommit[]] // each cell once
}

type GridSkippedCell = {
  readonly rowId: string
  readonly columnId: string
  readonly reason: 'read-only' | 'pending' | 'invalid' | 'changed'
  readonly message?: string | undefined // from `validate`, for 'invalid'
}

type GridSkipped = {
  readonly origin: GridCommit['origin']
  readonly cells: readonly GridSkippedCell[]
  readonly unreadable: boolean
  readonly outside: number // pasted cells past the last column, row or the row limit
}

// GridEditingProps, for an editable grid
readonly onCommit: (commit: GridCommit) => void | Promise<void>
readonly onSkip: (skipped: GridSkipped) => void
readonly onUndo: () => void
readonly onRedo: () => void
readonly pasteLabels: { readonly resolving: string; readonly cancel: string }

// GridPersonEdit
readonly resolve: (
  names: readonly string[],
  signal: SearchSignal,
) => Promise<ReadonlyMap<string, GridPerson>> // only names with exactly one match

// GridDatesConfig
readonly parse: (text: string) => GridDateRangeValue | undefined
```

- **Every cell is checked first**, with the same rules as its editor: `canEdit`, `cellStatus`, disabled choices, `allowClear`, `maxLength` and `validate`. Cells that fail are left alone and reported through one `onSkip`. Cells whose value would not change are left out silently. `onCommit` is not called when nothing is left.
- Clearing is allowed for text. Dates allow it by default. Options and people require `allowClear: true`. A disabled choice can stay or be removed but cannot be added.
- **Order.** `onSkip` follows `onCommit` in the same task, so the caller can show one message for both.
- The optimistic timing and `cellStatus` rules of G2 hold for every cell of a commit.

| Key                                  | Action                                |
| ------------------------------------ | ------------------------------------- |
| `Delete` or `Backspace`              | Clear the range or the active cell    |
| `Ctrl` + `X`                         | Copy, then clear in one commit        |
| `Ctrl` + `V`                         | Paste at the range or the active cell |
| `Ctrl` + `D`                         | Fill the range from its first row     |
| `Ctrl` + `Z`                         | `onUndo`                              |
| `Ctrl` + `Shift` + `Z`, `Ctrl` + `Y` | `onRedo`                              |

**Where a paste goes.** It starts at the top left cell of the range. One copied cell fills the whole range. A block fills a range whose rows and columns are both multiples of the block. In every other case the block is pasted once. Group rows are passed over, and the next line goes to the next item row. Select the pasted cells only if the active cell and the range have stayed in place and the targets still occupy the same rectangle. A paste never adds rows.

**Input.** Read the Aster format first, then plain text, then the first simple HTML table without merged cells. Use only the first available format. A leading quote opens a quoted field only if the closing quote comes just before a tab, line break or the end. Otherwise read the field literally up to the next separator. The worker reads table text without mounting any markup. Missing cells in short rows leave their targets alone. Reject inputs above 16,777,216 UTF-16 code units, 16,384 columns or 100,000 cells. Aster data also has the 500-row limit. Cut leaves cells alone if the grid could not paste the resulting Aster data.

If the clipboard has no supported format, the chosen data is malformed or too large, or the worker fails, call `onSkip` with `origin: 'paste'`, `cells: []`, `outside: 0` and `unreadable: true`. Every other skip has `unreadable: false`. Canceling a paste reports nothing.

**How text becomes a value.** The Aster format wins when the kind matches. A copied option id must exist in the target column, or else its label is used. All other content goes through its text:

- **text:** as it is, with line breaks turned into spaces. Text that is too long is skipped as invalid, never cut off.
- **options:** by label, ignoring case and outer spaces. A multiple value is split at commas, also at the Chinese `，` and `、`. One unknown label makes the cell invalid.
- **person:** by exact name. Call each distinct `resolve` function once with the unique names from its columns. Start all calls together. A name with no match or several is invalid.
- **dateRange:** through `dates.parse`.
- Empty text clears the cell.

**While names are resolved,** a small status with `resolving` and a **Cancel** button floats at the bottom of the grid after 300 ms. `Escape`, an edit, another paste and a new `resultKey` cancel the paste. A failed lookup makes only its own cells invalid.

Before writing, find each row and column by id again. Follow a moved row if its cell still has the original value. A new row object alone makes no difference. Report each changed value, missing or unloaded row, missing column or changed column kind as `changed` using the original ids. Keep the other cells and check their current permissions and validation rules.

**Filling.** In a standalone editable grid, the fill handle sits inside the bottom right corner of a range or a single editable active cell. Hide it during editing, on a single pending cell and in the timeline. Its 14 × 14 px target leaves the edit arrow accessible. A refetch with the same ids and values keeps the drag in progress. Dragging it up or down repeats the values of the range over the rows it passes. It copies and never continues a series. Filling upwards starts with the last source row. Only new rows are written. The outline is dashed over the preview. `Ctrl` + `D` and pasting one cell into a range do the same without a drag.

**Undo belongs to the caller**, because one history also covers schedule changes and edits outside the grid.

- `invertCells(commit.cells)` is a pure export that swaps `value` and `previous`.
- `createHistory` is a pure export with `record` and `replay` for entries of any type. It keeps the last 100 entries, and a new entry drops everything that was undone. `replay` runs one step at a time and moves on only when the callback returns `true`, so a refused step stays the next one. An entry that is recorded meanwhile joins after the answer.
- An undo is an ordinary write with the value it expects. The server refuses it when someone has changed the cell since, and the caller says so.
- The shortcuts work while the table has focus, and on the Gantt pane when its table is editable. An open editor keeps the browser's own undo. `historyKey` is the pure export that reads them.

### Selecting rows (G3c)

A result can have more rows than the page has loaded. So a selection is either a list of rows, or the whole result without some rows.

```ts
type GridSelection =
  | { readonly mode: 'some'; readonly ids: ReadonlySet<string> }
  | { readonly mode: 'all'; readonly except: ReadonlySet<string> }

// GridCommonProps
readonly selection: GridSelection
readonly onSelectionChange: (selection: GridSelection) => void
readonly itemCount: number // item rows of the whole result, without groups
readonly rowIds: (
  start: number,
  end: number,
  signal: SearchSignal,
) => Promise<readonly string[]> // item rows of a half-open interval of display rows
readonly selectAllLabel: string
```

- **Header checkbox.** It replaces the icon in the header of the selection column. It is checked when every row of the result is selected: `all` without exceptions, or `some` when every row is loaded and in `ids`. It is clear for an empty selection and mixed for every other one. Pressing a clear or mixed box selects the whole result. Pressing a checked box clears the selection. `Space` and `Enter` on the header cell do the same. An empty result disables it.
- **`Ctrl` + `A`** selects the whole result while the table has focus.
- **`Shift`-click on a row checkbox** gives every row from the last clicked checkbox to this one the new state of the clicked row. It never moves the range of cells. The last clicked checkbox is remembered by row id and index. Without one, when that row has moved, or after a new `resultKey`, it is an ordinary click.
- **Rows that are not loaded.** If a row in between is not loaded, the grid asks `rowIds` once for the whole interval. After 300 ms the clicked checkbox shows a spinner. Another change of the selection, `Escape` and a new `resultKey` cancel the request. A rejected request leaves the selection as it is. The caller reports the failure, because it made the request.
- **`Space` with a range of cells** gives all item rows of the range one state: selected, or cleared if all of them were selected. `Shift` + `Space` always selects them. So `Shift` + arrow and then `Space` is the keyboard path for neighboring rows.
- **Normal form.** `all` with every row as an exception becomes an empty `some`. `some` never becomes `all` by itself, because rows can be added to the result.
- **A new result.** `all` stands for one result. The caller replaces it with an empty `some` in the update that changes `resultKey`. The ids of `some` stay selected when a filter hides them, and the bar says how many are hidden.
- `isSelected(selection, rowId)` and `selectedCount(selection, itemCount)` are pure exports.

### The bulk bar (G3c)

```ts
type BulkAction = {
  readonly id: string
  readonly label: string
  readonly icon: IconName
  readonly tone?: 'destructive' | undefined
  readonly disabledReason?: string | undefined
  readonly onSelect: () => void
}

type GridBulkBar = {
  readonly label: string // names the toolbar
  readonly countText: string // "12 selected", "All 1,240 selected", "12 selected, 3 hidden"
  readonly actions: readonly BulkAction[] // in order of importance
  readonly moreLabel: string
  readonly clearLabel: string
  readonly busyText?: string | undefined
}

// GridCommonProps
readonly bulkBar?: GridBulkBar | undefined
```

- **Place.** `BulkBar` in `packages/ui` floats 16 px above the bottom edge of the grid, centered, on the `popover` surface with its border and shadow. It is open while the selection is not empty. In a timeline it belongs to the whole frame and not to the table beside the bars.
- **It covers no row for good and moves none.** A grid with `bulkBar` always keeps the height of the bar plus 32 px free after its last row, whether the bar is open or not. The status of a paste moves above the open bar.
- **Content.** `countText`, a divider, up to five actions with icon and label, a menu with the others, and an icon button that clears the selection. Destructive actions always sit in the menu, below a separator. Without any action for the menu there is no menu button. When the bar would be wider than the grid less 32 px, the last visible actions move into the menu until it fits. This is settled before the bar is painted.
- **Motion.** It comes in with opacity and an 8 px rise in `duration-base`, and leaves in `duration-fast` with its last content. Under `prefers-reduced-motion` only the opacity changes.
- **Keyboard.** It is a `toolbar` directly after the table in tab order, with one tab stop. Arrow keys, `Home` and `End` move inside it. `Escape` returns to the table. When the bar closes with the focus inside, the focus goes to the table.
- **Screen readers.** `countText` is announced when the bar opens, and again once it has stopped changing for 400 ms. Closing is silent.
- **Busy.** With `busyText` the bar shows a spinner and this text in place of the count, and every action and the clear button are disabled but stay focusable. Row checkboxes keep working.
- **A disabled action** in the bar stays focusable and shows its reason as a hint. In the menu the reason stands below its name.

The grid only selects. Every bulk action belongs to the caller: it asks the server what would change, shows that, and applies it after the person has agreed.

### Stories and tests

- **Story `Ranges`** (G3a): a read-only grid with groups, pinned columns and rows that load on demand.
- **Story `Clipboard`** (G3b): the plan of `Editable` with every kind of column, read-only and pending cells, a name that matches two people, undo and redo buttons and a message that reports skipped cells.
- **Story `Bulk`** (G3c): 1,240 items in groups that load on demand, a filter that hides selected rows, more actions than fit, a destructive, a disabled and a slow action, and a message that reports the ids or exceptions each action received.
- **Unit tests:** range moves from every corner, loaded rows, group rows and the limit; the three formats and the parser, including quoted cells, `\r\n` and a trailing line break as Excel writes it; paste placement; every text conversion; skipped reasons; `invertCells` and `createHistory`; every change of a `GridSelection`, its normal form and counts, also for `all` with exceptions.
- **Browser flows for rows:** the header checkbox, `Shift`-click across loaded and unloaded rows, canceling that request, `Space` with a range, the bar by keyboard, its menu in a narrow grid, and the focus after clearing.
- **Browser flows:** ranges by mouse and keyboard, with scrolling at both edges, and links, in three engines. Copy and paste with real keys in Chromium, also while other text on the page is selected. Playwright's Firefox does not press the browser's own copy key, and its WebKit for Windows reads an empty clipboard back, so both get synthetic events. Copying to and from Excel, and between tabs in Firefox and Safari, stays a manual release check.

## G4: rows in order by hand

```ts
// GridProps, only on a grid of its own
readonly ordering?: {
  readonly labels: ReorderLabels
  readonly name: (row: Row) => string
} & (
  | { readonly sorted: string } // why a person cannot order rows now
  | {
      readonly onMove: (
        selection: GridSelection,
        placement: { readonly beforeId: string } | { readonly afterId: string },
      ) => Promise<void>
    }
)
```

- **The grip** stands before the number of the row. Dragging it 4 px starts a move. A press opens a menu with "Move up" and "Move down". With `sorted` the grip explains why the order is fixed.
- **From the keyboard** `Alt` + `ArrowUp` and `Alt` + `ArrowDown` move the active row by one place, and the context menu key or `Shift` + `F10` opens the menu. Focus follows the row, and its new position is announced.
- **A selected row takes the whole selection along.** Another row moves alone.
- **The place is a neighbor.** The line shows the gap, and the caller gets the row before or after it. A row stays within its group.
- **The rows move with the answer.** The line stays until `onMove` settles, and no other move starts meanwhile. The caller explains a refusal and always resolves the promise. `Escape`, a new `resultKey` or a lost capture ends a drag without a move.
- **Story `UI/GridOrder`** moves a row in a group from the keyboard and from the menu. The browser flow of the project list drags one.

## T1: read-only timeline

### Public API

`@aster/timeline` exports `Timeline` along with its discriminated-union types (`TimelineScale`, `TimelineMode`, `TimelineTick`, `TimelineBarDetail`, `TimelineBar`, `TimelineLaneHeader`, `TimelineItemRow`, `TimelineLaneRow`, `TimelineRow`, `TimelineSplitConfig`, `TimelineGridConfig`, `TimelineItemProps`, `TimelineLaneProps`, `TimelineProps`) `timelineScales` and `needsReview`. `CalendarDate`, `Weekday`, `WorkCalendar` (renamed from T1's `TimelineCalendar` in G2 so timeline and grid share one type), and `calendar.ts` live in `@aster/ui` with no re-export from `@aster/timeline`.

- **Discriminated row configuration (`types.ts`).** `TimelineProps<Row>` is a union of `TimelineItemProps<Row>` (`rowKind: 'item'`, where `mode: 'table' | 'split'` requires `grid`, scheduled items require a `bar`, and groups are modelled separately as `{ kind: 'group', id, label }`) and `TimelineLaneProps` (`rowKind: 'lane'`, `mode: 'split' | 'timeline'`, required `laneHeaderLabel`, `laneDetailsLabel`, `laneDetailsCloseLabel`, `laneStatSeparator`, and `grid?: never`). Both projections share one `rowCount`, a required `resultKey: string` identifying the logical query result, and a required `layoutRevision: string | number`. When it changes, mounted rows are measured again and pending keyboard moves are resolved again. Other rows keep the sizes that are known, so the page stays where it is. `TimelineBar` requires a caller-formatted `accessibleDescription`, and `TimelineBarDetail` requires localized labels/text (`nodeFieldLabel`, `countFieldLabel` + exact uncapped `countText`, `filterFieldLabel` + `filterStateText`) whenever the corresponding field is present.
- **Shared window adapter (`@aster/grid`).** `@aster/grid`'s main entry exports the immutable window adapter and range helpers (`useObservedRef`, `useRect`, `useWindow`, `windowRange`, `mountedIndices`, `overscan`, `WindowAxis`, `WindowItem`, `WindowSnapshot`, `GridEmbeddedConfig`) used by both `Grid` and `Timeline`. `WindowAxis.scrollToOffset(offset, behavior?)` accepts an optional `'auto' | 'smooth'` scroll behavior (default `'auto'`) for explicit horizontal navigation actions ("Today" and cluster chooser picks, chosen through `usePrefersReducedMotion()`), while `WindowAxis.revealRange` intentionally takes **no** `behavior` parameter because APG keyboard and focus-entry reveal must always jump instantly. `createWindowStore` and the mutable `Virtualizer` instance stay private; `useRect` updates directly from `ResizeObserver` without rAF deferral and clears its retained DOM element reference on detach/unmount; `packages/timeline/src/window.ts` is retired.
- **Pure calendar helpers (`packages/ui/src/calendar.ts`, `@aster/ui`).** Plain `{ year, month, day }` calendar dates (`CalendarDate`), `Weekday`, and `WorkCalendar` (`{ isNonWorking }`, renamed from T1's `TimelineCalendar`) with civil-day math (no `Date`, no time zones): `dayNumber`, `dateFromDayNumber`, `addDays`, `diffDays`, `dayOfWeek`, `compareDates`, `daysInMonth`, `isLeapYear`, `isValidDate`, `isWeekend`, `parseCalendarDate`, `formatCalendarDate`.
- **Scale and ticks (`scale.ts`).** Seven steps (`day` 40 px/day, `week` 20, `month` 10, `two-months` 6, `quarter` 4, `half-year` 2, `year` 1) with `dateToX`, `clipIntervalToRange`, exact clipped `barRect` (preserving center and omitting out-of-range bars, with no 16 px floor), exact day-centered `milestoneRect`, `hitRegion` (separate `>= 24 × 24` target centered on the fractional date and clamped to `[0, totalWidth]`), `visibleUpperTickRect` (keeping period labels inside their visible fragment until displaced), `totalTimelineWidth`, `todayLineX`, `generateTicks` (two-tier upper/lower headers), and `nonWorkingSpans` (preserving 1 px isolated holidays; below 4 px a day it leaves out spans that hold only weekly days off, because their stripes would hide the holidays). Clipped in-range layout dates drive packing, chronological ordering, midpoints, and vertical arrow matching while original caller dates stay for disclosure.
- **Interval packing and layout (`packing.ts`).** Deterministic greedy earliest-start packing (`packIntervals`) orders clipped in-range intervals by `(start, inputOrder)` and assigns each interval to the first sub-lane whose last bar ends strictly before the interval's start (`end < start`, inclusive calendar days). `maxOverlapDepth` computes the maximum simultaneous overlap via sweep-line and proves `laneCount === maxOverlapDepth`. `laneRowHeight`, `barSubLaneY` and `itemBarY` derive exact pixel heights and vertical offsets strictly from CSS-measured `MeasuredLaneMetrics` (zero hardcoded pixel guesses). `barContentTier` reserves title space (`min-w-12`) first and chooses progressive metadata tiers (`full`, `no-count`, `tag-title`, `icon-title`, `title-only`, `empty-bar` at `>= 24 px`, `mark-only` below `24 px`) from painted bar width and measured bar height; `crowdedBarClusters` groups all intersecting hit regions within a sub-lane (including milestones and wider neighbors) in O(N) time into one shared cluster overlay trigger with lazy detail materialization.

### Layout and shared scroll

- **Native vertical flow without an outer horizontal scroller.** `TimelineFrame` places the toolbar outside one native vertical scroll container (`data-chart-height` with `overflow-x-hidden overflow-y-auto`) with no outer `overflow-x-auto` wrapper, so horizontal wheel gestures over a pane can never chain to an outer frame. Both row canvases (`Grid` `tbody` or `TimelineLaneSidebar` canvas, and `TimelinePane` `tbody`) sit in normal flow and move natively with rows placed once at their absolute virtual start (`--lane-y` / `--row-y`). There is no `--scroll-y`, no `createScrollSync`, no sticky viewport, and no phantom height box.
- **Sticky headers and clipping.** Grid `thead`, the lane heading, and the two-tier time heading use `sticky top-0 z-sticky`, while `SplitPane` root and every intervening pane wrapper between sticky headers and the vertical scroller use `overflow-x-clip overflow-y-visible`. The grid body and the time table use `isolate` so pinned cells and bars never paint above sticky headers.
- **Bottom horizontal strips and wheel bridge.** Grid scrolling columns and the timeline calendar each have a native horizontal scrollbar strip in a bottom row outside the vertical scroller (`TimelineStripRow` + `TimelineHorizontalStrip`), aligned to the vertical scroller's `clientWidth` on `bg-card` with a top `border-subtle` only, intrinsic native thin scrollbar height (`scrollbar-thumb` / `scrollbar-thumb-hover`), and a `--timeline-strip-min` floor. Each strip is a sibling of the pane surfaces (so strip wheel events never reach the bridge), owns its X offset, and feeds its horizontal virtualizer and bounded X translation (`--grid-x` or `--timeline-x`). Selection and pinned Grid columns stay outside the moving track with opaque fills. A narrow reviewed capability (`packages/ui/src/pan-bridge.ts`) registers exactly one passive `wheel` listener on its surface parameter, removes the matching `(surface, handler)` pair on cleanup, and executes one `strip.scrollLeft += delta` increment inside that handler to forward horizontal `deltaX` (normalized for `deltaMode`) and `Shift+wheel` `deltaY` (when `deltaX === 0`) while ignoring `ctrl`/`meta` zoom and vertical deltas and never calling `preventDefault`. No general `Element.scrollLeft` or `Event.target` host grant exists.
- **Three view modes:** `table`, `split`, and `timeline`. Observation uses node-identity lifecycle (`useObservedRef` + `useRect` + `useWindow`) so switching `table → timeline → split` cleanly attaches, measures, and reveals the active bar once the viewport finishes measuring.
- **APG Window Splitter (`packages/ui/src/split-pane/`).** `SplitPane` writes `--pane-width` (`0..8192` px) with a stable primary-pane ID referenced via `aria-controls`, a caller label identifying the primary pane, and effective bounds clamped to the vertical scroller's measured usable width (`clientWidth`) so the leading pane yields first to preserve the trailing timeline pane's measured minimum (`--timeline-pane-min`, `6rem`). Specifically, `leadingMax = min(split.max, max(0, usable - divider - trailingMin))` and the effective leading width is `clamp(preference, leadingMin, leadingMax)`, where `leadingMin` is embedded `Grid`'s measured minimum (including its 96 px scrolling reserve). When `usable - divider < leadingMin + trailingMin`, the leading pane takes `max(0, usable - divider - trailingMin)`, panning through its own strip while clipping its scrolling region; table-only (`mode: 'table'`) or timeline-only (`mode: 'timeline'`) mode suits such hosts. Clamping never overwrites the caller's stored preference, so widening the host restores it. The separator provides a 24 px unobstructed hit target (`w-6 sticky top-0` with `data-chart-height`), pointer drag (preview until release, `Escape` cancels), keyboard resize (`ArrowLeft`/`ArrowRight` ±16 px, `Shift` ±64 px, `Home`/`End` bounds), and `Enter` to collapse and restore directly from the clamped controlled `width` while keeping the separator reachable. `SplitPaneMenu` provides the toolbar menu path (Narrow, Widen, Collapse/Restore, Reset).
- **Measured metrics only.** Header (`--timeline-header-h` / `--grid-header-h`), row (`--row-h`), group (`--timeline-group-h`), trailing pane minimum (`--timeline-pane-min`), bar (`--timeline-bar-h`), gap (`--timeline-bar-gap`), lane padding (`--timeline-lane-pad`), divider width, usable host width, and intrinsic single-line lane header height are measured from probes in scope. Embedded `Grid` group rows use `data-timeline-group=""` (`--timeline-group-h`) while standalone `Grid` keeps `h-11`. Both axes stay disabled until positive measurements exist and re-measure/re-anchor on density or root font-size changes.

### Two row kinds

- **Item rows (`rowKind: 'item'`).** Carry one required bar per scheduled item row (`kind: 'item'`) or an explicit group row (`kind: 'group'`) beside embedded `@aster/grid`, sharing `GridSharedVertical`, one bounded active row (`-1` header or `0..rowCount-1`, committed on shrink), and validated row identity/loading alignment. Embedded `Grid` uses a single discriminated `embedded` prop branch (`onRangeChange?: never`) and holds only its local `activeColumn`.
- **Lane rows (`rowKind: 'lane'`).** Pack each mounted lane once and share its geometry across panes. Row height is `max(packedHeight, measuredLaneHeaderHeight)` and measured by the shared virtualizer. The lane sidebar shows `Avatar` / `AgentAvatar`, truncated name and single-line stats with shared `Tooltip` hints outside the tab order, plus one keyboard-operable header popover button (`laneDetailsLabel`) disclosing the full unwrapped name and stats of the active assignee.

### Calendar marks and bars

- Caller-supplied `calendar.isNonWorking(date)` shades non-working day columns (`bg-timeline-nonworking`) and lower ticks, preserving 1 px isolated weekday holidays without dividing borders. Partial 1 px header ticks clip padding inside their inner span and omit `border-r` when `width <= 1`.
- Today is highlighted in the lower header (`bg-selected text-selected-foreground`) and drawn as a 2 px vertical line (`bg-timeline-today`) above the shading and row surfaces and behind dependency lines and bars. When `today` lies outside `[rangeStart, rangeEnd]`, the Today button is disabled and no line is drawn; when in range, clicking Today centers `todayX` with edge clamping.
- Regular bars use opaque `bg-timeline-bar` with a 3 px `border-type-<kind>` start edge and progressive content tiers (`barContentTier`) reserving title readability (`min-w-12`) first with bounded `Tag` (`max-w-24`) and node (`max-w-24`) slots, replacing the text type `Tag` with `TypeIcon` (`sm`, including `task` / `ListTodo`) on narrower bars, stepping down to `empty-bar` at `>= 24 px`, and keeping exact painted geometry inside a `>= 24 × 24` centered hit target for `mark-only` marks below `24 px` with `ring-border-strong` outlines.
- Out-of-filter bars (`dimmed: true`) use opaque `bg-sunken`, `border-border-subtle`, `text-muted-foreground`, neutral gray `Tag`/`StatusDot`, and `border-border-strong` edges/diamonds (zero opacity reduction).
- Milestones render as rotated diamonds (`rotate-45`) with sharp corners and a `border-border-strong` edge, centered on their exact calendar date inside a `>= 24 × 24` hit region.
- Hovering a bar or pressing `Space` opens a shared `BasePopover` card inside the `Scope` overlay host with full unwrapped values (wrapping `DetailTypeBadge`, stage, exact uncapped `countText`, filter state, owner, estimate, schedule, dependencies). Clicking or hovering a crowded cluster opens a shared chooser card (`data-timeline-cluster`) listing all intersecting members in that sub-lane; pressing `Enter` on any clustered bar preserves its imperative item override (`details.reason === 'imperative-action'`) and opens that bar's detail card directly. Any scroll in the timeline closes a card opened by hover and the lane hints, because they follow their anchor and would otherwise slide under the resting pointer and take its wheel events. After a scroll, hover opens nothing until the pointer moves again. A card opened with `Enter` or a click stays open.

### Keyboard and accessibility model

- Follows the WAI-ARIA APG grid pattern. The timeline pane (`table[role="grid"]`) is **one tab stop** (`tabIndex={0}`) with `aria-colcount` (`1` for item rows, `-1` for variable-length lane rows) and `aria-activedescendant` referencing the active bar's `<td>` (`gridcell`), whose `aria-colindex` is its stable 1-based chronological ordinal computed before horizontal filtering.
- `ArrowLeft` / `ArrowRight` and `Home` / `End` traverse clipped in-range bars within the active row in stable `(start, inputOrder)` order, matching packing and DOM order. `Ctrl+Home` / `Ctrl+End` jump to the first/last row.
- `ArrowUp` / `ArrowDown` and `PageUp` / `PageDown` skip only known-empty rows and choose the bar whose clipped midpoint is closest to the current bar's midpoint (ties broken by `(start, inputOrder)`). Crossing into an unloaded row records a `BoundPendingMove` bound to `{ resultKey, rangeKey, sourceRow, sourceBarId }`, scrolls the shared window to request the range, clears `aria-activedescendant`, and resolves automatically once data or `layoutRevision` updates (`resolveBoundPendingMove`) — restoring the source position on `Escape` or when all remaining rows resolve empty/out-of-range, and resetting on `resultKey` change.
- Active bar reveal runs on BOTH horizontal (`WindowAxis.revealRange`) and vertical sub-lane (`WindowAxis.revealItemSubRange`) axes on focus entry (via a narrow `<table>`-only `onFocus` capability in `packages/ui/src/`), keyboard selection, Grid active-row handoff, mode switches once measured, density/font re-anchoring, and `Enter`.
- `Space`, and `Enter` in a timeline without `onOpen`, opens the active bar's detail card in interactive mode directly (moving focus inside the card, including upgrading an open hover card or overriding a crowded cluster); `Escape` closes it and returns focus to the timeline grid. Pointer hover opens passively without moving focus away from another focused control.
- Each bar's concise caller-formatted accessible name sits in `<span className="sr-only">` inside the bar trigger (visual chrome is `aria-hidden="true"`), paired with an outside-table `sr-only` `aria-describedby` description carrying the caller's `accessibleDescription` (and active assignee summary in lane mode).

### Tokens and geometry

- **Work item type, scrollbar and component color tokens:**
  - `type-task`: `blue.light.9` / `blue.dark.9` (`ListTodo` glyph in `TypeIcon`);
  - `scrollbar-thumb` and `scrollbar-thumb-hover`: `gray.light.9` / `gray.dark.9` and `gray.light.10` / `gray.dark.10` (≥ 3:1 against `fields`, `rows` and `timeline` surfaces in both themes);
  - `timeline-nonworking`: `gray.light.3` / `gray.dark.2`;
  - `timeline-today`: `violet.light.9` / `violet.dark.11`;
  - `timeline-bar`: `gray.light.2` / `gray.dark.5`.
- **Component, density and motion tokens (`packages/tokens/src/component.tokens.json`, `semantic.tokens.json`):** `timeline-header` (56 px), `timeline-group` (44 px), `timeline-pane-min` (96 px / `6rem`), `timeline-strip-min` (8 px / `0.5rem`), `timeline-bar` (28 / 24 px), `timeline-bar-gap` (4 px), `timeline-lane-pad` (6 / 4 px), `delay-intent` (250 ms) and `animation-pulse` (`aster-pulse`, 1600 ms). The token generator enforces exact density membership (`comfortable`, `compact`) and strictly positive dimension values (`> 0`) with failing mutations in `packages/tokens/fixtures.mjs`, and `tooling/check-ui-policy/css.mjs` probes the timeline metric, strip-floor, scrollbar, pulse and delay rules in `packages/ui/src/styles.css` across both densities with wrong-value mutations in `tests/css/mutations.mjs`.
- **Contrast pairs (`packages/tokens/src/contrast.json`):** `type-foreground` on `type-task` ≥ 3; `foreground` and `muted-foreground` on `timeline` ≥ 4.5; `ring` on `timeline-bar`, `sunken`, `accent`, `card`, `rows` and `timeline-nonworking` ≥ 3 (`timelineFocusIndicator` and `timelineMarkFocus`); `border-strong` on `card`, `sunken`, `rows`, `timeline` and `timelineMarkOutline` (`card`, `sunken`, `accent`, `timeline-nonworking`) ≥ 3; `timeline-today` on `card`, `sunken`, `rows` and `timeline` ≥ 3, all with failing mutations in `packages/tokens/fixtures.mjs`.
- **Geometry registry (`tooling/check-ui-policy/geometry.json`):**
  - `packages/grid/src/geometry.ts`: `--grid-x` (`-65536..0`);
  - `packages/ui/src/split-pane/geometry.ts`: `--pane-width` (`0..8192`);
  - `packages/timeline/src/geometry.ts`: `--lane-y` (`0..16777216`), `--lane-height` (`24..65536`), `--timeline-height` (`0..16777216`), `--timeline-width` (`0..16777216`), `--timeline-x` (`-16777216..0`), `--bar-x` (`0..16777216`), `--label-x` (`-16777216..16777216`), `--bar-width` (`1..16777216`). (`--scroll-y` deleted.)

### Stories, tests and contract adjustments

- **Stories (`apps/storybook/src/timeline.stories.tsx`):** `PlanGantt` (10,000 item rows beside `Grid`), `PeopleSchedule` (200 people over 3 months with overlapping packed bars, exact count `123`, and isolated Wednesday Dec 23 holiday), `Scales` (all 7 steps starting at week scale), `ScalesYear` (year-scale baseline showing exact tiny marks, milestones, crowded clusters, and 1 px isolated holiday), `Loading` (strictly range-driven loading, pending unloaded keyboard navigation skipping known-empty row 20, `resultKey` replacement, count shrink 200 → 10 → 0 and regrowth), and `Empty`. All 6 stories are registered across all 8 cells in `tooling/browser-plan.mjs` and `tests/browser/visual.spec.ts`.
- **Play, unit and browser proofs:** synchronous single-evaluation native vertical scroll proof on the same connected row nodes, exact row 500 top relative to sticky header and last row 9999 visibility, identical mounted `data-index` sets, embedded `grouped` group-row height matching `--timeline-group-h`, 20 px root font scaling against mounted bar faces and live density switching at scroll depth, mode remount (`initialMode: 'table'` → `timeline` → `split`) with focus-entry reveal, 15-sub-lane vertical sub-range reveal, trusted individual horizontal wheel and `Shift+wheel` pan gestures (with `Shift+wheel` vertical movement derived from an off-bridge `overflow-y: auto` probe, zoom-predicate exclusion verified via dispatched `Ctrl`/`Meta` `WheelEvent`s leaving both strips and `scrollTop` unchanged, and `innerWidth === viewportWidth` asserted at the start and end of every grid and timeline check), narrow-host (`420 × 720`) leading-yields-first clamping preserving `trailingWidth === timeline-pane-min` with `elementFromPoint` verified inside the timeline surface before centre wheeling and stored preference restored on widening, embedded Grid horizontal strip with real `th`/`td` pins and `F2` reveal after X reset, APG splitter (`aria-controls`, measured usable width & min reserve, mixed menu-collapse + `Enter` restore, committed drag and `Escape` cancel), middle-date Today centering and out-of-range Today disabling, sticky upper-tier labels and 1 px `endOnJan1` final ticks, real `elementsFromPoint` layering, hover focus preservation and hover→Enter transition, Year-scale real-coordinate cluster clicks and direct `Enter` override, active-lane keyboard disclosure, and strict React Compiler coverage across Web and Storybook.
- **Contract adjustments:**
  - `GridProps<Row>` is a discriminated union between standalone mode (`embedded?: undefined`, required `onRangeChange`) and embedded mode (`embedded: GridEmbeddedConfig`, `onRangeChange?: never`). `TimelineGridConfig<Row>` omits every prop `Timeline` already owns (`rowCount`, `embedded`, `onRangeChange`, `resultKey`, `layoutRevision`, `formatCount`, and `today` / `calendar` inside `dates`) and `Timeline` passes its own values down to the embedded `Grid`; standalone `Grid` behavior remains unchanged.
  - `@aster/grid` exports the shared immutable window hooks and range helpers from its existing main entry without re-exporting `createWindowStore` or adding a new subpath.
  - `packages/ui/src/pan-bridge.ts` holds the sole reviewed passive `wheel` + `strip.scrollLeft +=` capability in `tooling/deps/capabilities.mjs` and `tooling/conflicts/host.mjs`, verified by TypeScript symbol identity with no `Element.scrollLeft` or `Event.target` host grant.
  - `packages/ui/src/motion.ts` holds the sole reviewed `window.matchMedia('(prefers-reduced-motion: reduce)')` + `.matches` + paired `'change'` listener capability in `tooling/deps/capabilities.mjs` and `tooling/conflicts/host.mjs`, verified by TypeScript symbol identity.
  - `packages/ui/src/` holds a narrow `<table>`-only `onFocus` capability in `tooling/deps/capabilities.mjs` and `tooling/check-ui-policy/i18n.mjs` for grid/timeline focus-entry reveal (`onBlur`, `onFocusCapture`, `onFocusIn`, non-`table` tags, and non-UI files stay rejected), and a narrow `<div>`-only `onScrollCapture` capability for closing hover cards (`onScroll`, other tags, and non-UI files stay rejected).
  - `SplitPaneMenu` provides the toolbar menu path while `Enter` on the separator follows the APG window splitter collapse/restore contract directly from controlled `width`.

### Known limits (T1)

- **Calendar year domain:** `calendar.ts` targets standard 4-digit Gregorian civil years (`0000`–`9999`). Signed negative years and 5+-digit years are outside the supported scheduling domain (`formatCalendarDate` pads to 4 characters without separate sign handling).
- **Extreme lane and canvas extents:** Geometry bounds cap `--lane-height` at `65,536 px` (above ~2,047 simultaneously overlapping sub-lanes in comfortable density) and horizontal/vertical canvas coordinates at `16,777,216 px`. Coordinate rebasing is deferred until larger extents are needed.

## T2: dependencies and the critical path

T2 draws dependency lines between the bars of item rows and marks the critical path. It is read-only: T4 adds creating, changing and removing dependencies. Lane rows (people schedule) have no dependency lines.

### Backend requirements

The client draws what it is given and derives no scheduling result. For the current result, the server supplies:

- **Dependencies** with a stable ID, a kind (`finish_to_start`, `finish_to_finish` or `start_to_finish`), both endpoints, whether the line is critical, and whether the current schedule breaks it. Working-day offsets and calendars decide that, so the client cannot.
- **Endpoints** with the bar ID, its dates, and its display row index in the current result. An endpoint outside the result (filtered out, collapsed, or in another project) has a title and no row index.
- **The critical path** as one flag for each bar, plus the total float and whether the calculation is partial. The caller formats the float and the partial notice.

### Public API

```ts
type TimelineDependencyKind =
  'finish-to-start' | 'finish-to-finish' | 'start-to-finish'

type TimelineEndpoint =
  | {
      readonly barId: string
      readonly row: number // zero-based display row in the current result
      readonly start: CalendarDate
      readonly end: CalendarDate
      readonly milestone?: boolean | undefined
    }
  | { readonly barId: string; readonly row?: undefined }

type TimelineDependency = {
  readonly id: string
  readonly kind: TimelineDependencyKind
  readonly from: TimelineEndpoint // predecessor
  readonly to: TimelineEndpoint // successor
  readonly violated: boolean
  readonly critical: boolean
}

// Replaces the plain `dependencies` text of TimelineBarDetail.
type TimelineBarLink = {
  readonly dependencyId: string
  readonly kind: TimelineDependencyKind
  readonly title: string // the other bar
  readonly relationText: string // such as "Finish to start, 2 days later"
  readonly violatedText?: string | undefined
  readonly target?: { readonly barId: string; readonly row: number } | undefined
}

type TimelineBarDetail = {
  // ...
  readonly predecessorsLabel: string
  readonly predecessors: readonly TimelineBarLink[]
  readonly successorsLabel: string
  readonly successors: readonly TimelineBarLink[]
  readonly noLinksText: string
  readonly criticalLabel?: string | undefined // field name, when the path is shown
  readonly criticalText?: string | undefined // such as "Critical, no float"
}

// TimelineBar
readonly critical?: boolean | undefined

// TimelineItemProps
readonly dependencies?: readonly TimelineDependency[] | undefined
```

- **The caller owns both switches.** Showing dependencies means passing `dependencies`. Showing the critical path means setting `critical` on bars and dependencies. The package has no toggle state, and the story puts both toggles in `toolbar`.
- **One source for dates.** When an endpoint's row is loaded, its dates must equal its bar's dates. Otherwise the line would miss the bar, so `Timeline` throws `TIMELINE_DEPENDENCY_DATES`. An endpoint row outside `0..rowCount - 1` throws `TIMELINE_DEPENDENCY_ROW`, and a duplicate ID throws `TIMELINE_DEPENDENCY_ID`. While a new `resultKey` or `layoutRevision` is loading, the caller passes the new result's dependencies together with its rows.
- **`TimelineLaneProps` has `dependencies?: never`.**

### Which lines are drawn

- A line is drawn when at least one endpoint row is in the mounted window. A line that only passes through the window is drawn when it is highlighted or critical.
- An endpoint outside the result draws a 16 px stub that ends in a small open circle at its known side.
- An endpoint outside `rangeStart..rangeEnd` ends at the edge of the canvas, without an arrowhead when it is the successor.
- Selecting the lines is linear in the number of dependencies. Scrolling inside the mounted window neither selects nor routes again.

### Routing (`packages/timeline/src/routing.ts`)

`routeDependency` is a pure function from two endpoint boxes, the kind and the row boundaries to a list of points. A second pure function turns the points into an SVG path with 4 px rounded corners. Both have unit tests.

- Lines are orthogonal. They leave the predecessor horizontally with an 8 px lead and enter the successor horizontally with a 12 px lead. Every arrowhead is 7 px long and 7 px wide. The stroke ends at its base with at most 1 px of overlap. Only the tip touches the successor's edge at its vertical center.
- **Sides.** Finish-to-start runs from the end side to the start side, finish-to-finish from end to end, and start-to-finish from start to end. A milestone uses the points of its diamond.
- **Direct route.** When the successor's side is at least 20 px beyond the predecessor's side, the line has one vertical segment, placed 12 px before the successor. Lines that share a successor therefore share their last segments.
- **Detour.** Otherwise the line leaves by its lead, turns along the boundary next to the predecessor's row in the direction of the successor, and then enters. It never runs back through either bar. The horizontal segment covers the 1 px row divider exactly for a 1 px stroke. A 2 px stroke also covers the pixel below the divider.
- **Same row.** Both endpoints in one row use the boundary below that row.
- Coordinates are whole pixels for horizontal and vertical segments, offset by half a pixel for odd stroke widths, so that lines stay sharp.

There is no Worker. The window limits the work to the mounted rows, and each line costs the same: 500 lines take about 2 ms. A Worker would add a frame of delay and stale lines while scrolling.

### Drawing

- Every item and lane timeline paints the background track in this order: non-working shading, row surfaces, the today line, and the dependency SVG when there are dependencies. The table paints the bars above this track. Each mounted row, including groups and unloaded rows, has a surface at the same position and height for the group fill, active fill and divider. The `<tr>` retains its measurement ref, attributes, size and a transparent bottom border.
- One SVG lies in the calendar canvas. It moves with the canvas, so scrolling never repositions it. It covers the mounted rows only, and its coordinates start at its own corner, so they stay exact far down the list.
- The SVG is `aria-hidden` and takes no pointer events. The detail card carries the same information in text.
- **Line looks.** Color and weight show the critical path, and dashes show a broken dependency. The two combine, and neither relies on color alone.

| State                 | Stroke                            |
| --------------------- | --------------------------------- |
| Normal                | 1 px `timeline-link`              |
| Highlighted           | 2 px `ring`                       |
| Critical              | 2 px `timeline-critical`          |
| Violated              | dashed `4 3`, 1 px `warning-text` |
| Violated and critical | dashed, 2 px `timeline-critical`  |

- **Highlight.** The direct predecessors and successors of the hovered bar, or of the active bar while the pane has keyboard focus, are highlighted. Highlighted lines draw last. The other lines fade to 40% opacity only while a bar is highlighted. The change takes `duration-fast`, and is instant under `prefers-reduced-motion`.
- **Milestones and narrow marks** always have transparent triggers. Diamonds have sharp corners and a `border-strong` edge. On hover, the diamond or mark edge changes to `foreground`. The active trigger draws a `ring` focus outline with at least 3:1 contrast against the shading and active row.
- **Critical bars** get a 2 px `timeline-critical` outline inside their box, and critical milestones get it around the diamond. The type edge, text and focus outline keep their places. A dimmed bar keeps its critical outline.
- New tokens `timeline-link` and `timeline-critical` reach 3:1 on every surface under the canvas: `rows`, `timeline`, `timeline-nonworking`, `table-row-hover` and `table-row-selected`. `timeline-critical` also reaches 3:1 on `timeline-bar`, `sunken` and `card`. Each has a failing mutation.

### Detail card and keyboard

- The card lists predecessors and successors, each with its title, its relation text and, when broken, a warning icon with `violatedText`. Long lists scroll inside the card.
- List text aligns with its label. A link with a `target` is a button with a trailing `muted-foreground` chevron and a hover fill extending beyond the text. Pressing it closes the card, makes that bar active, reveals it on both axes and focuses the timeline pane. If its row is not loaded yet, the move uses the same bound pending move as the arrow keys. A link without a `target` is plain text.
- `accessibleName` and `accessibleDescription` come from the caller. Only the description includes the dependency count and critical state.

### Stories and tests

- **Stories:** `Dependencies` shows every kind, a detour, several lines into one successor, a milestone, a broken dependency, an endpoint outside the result and one outside the range, with toolbar toggles for dependencies and the critical path. Both are on at first. The first row has an incoming stub for the predecessor outside the result.
- **Unit tests:** every kind in both vertical directions, direct and detour, same row, milestones, arrowhead clearance, divider alignment, range edges, rounded corners shorter than their radius, line selection for the mounted window, the three assertions and the benchmark.
- **Browser flow in three engines:** row surfaces paint below the lines and arrow tips meet the painted edges of their bars at two scales, after scrolling to the middle of 10,000 rows, after a density switch and after a pane resize. Bars stay clickable through and beside lines. Hover and keyboard focus highlight the right lines. A link button moves to a loaded and to an unloaded row. Both toggles work.

## T3: schedule editing

T3 changes the dates of bars on item rows. The server calculates every result. The client sends what the person asked for, shows the proposal, and applies exactly that proposal. Creating and removing dependencies on the canvas is T4. Moving work between people on lane rows gets its own contract.

### Backend requirements

- **Preview** takes one change and returns every affected bar with its current and proposed dates, the reason, and an opaque token that binds the request to the plan it was calculated from.
- **Apply** takes the token and fails as stale when the plan has changed. It returns a receipt for undo.
- **Permission** for each bar, so that the client offers editing only where it can succeed. Members who may edit an item may reschedule it.

### Public API

The caller owns the requests. `Timeline` owns the pointer and the date picker, reports what the person asked for, and draws what it is given.

```ts
type TimelineScheduleChange = {
  readonly barId: string
  readonly part: 'bar' | 'start' | 'end' // what the person moved
  readonly start: CalendarDate
  readonly end: CalendarDate
}

type TimelineProposedBar = {
  readonly barId: string
  readonly row?: number | undefined // absent outside the current result
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly title: string
  readonly fromText: string // such as "Dec 2 → Dec 6"
  readonly toText: string
  readonly reasonText?: string | undefined // such as "Follows Prepare the release plan"
}

type TimelineProposal = {
  readonly change: TimelineScheduleChange
  readonly status: 'loading' | 'review' | 'applying' | 'failed'
  readonly statusText: string // "Checking the plan…", "5 items move, the plan ends 2 days later"
  readonly bars: readonly TimelineProposedBar[] // empty while loading
}

type TimelineSchedulingLabels = {
  readonly editDatesLabel: string
  readonly changesLabel: string
  readonly cancelLabel: string
  readonly applyLabel: string
  readonly regionLabel: string
  readonly closeLabel: string
}

type TimelineScheduling = {
  readonly proposal?: TimelineProposal | undefined
  readonly onChange: (change: TimelineScheduleChange) => void
  readonly onApply: () => void
  readonly onCancel: () => void
  readonly formatDraft: (start: CalendarDate, end: CalendarDate) => string
  readonly labels: TimelineSchedulingLabels
  readonly dates: TimelineGridDatesConfig
}

// TimelineBar
readonly editable?: boolean | undefined

// TimelineItemProps. TimelineLaneProps has `scheduling?: never`.
readonly scheduling?: TimelineScheduling | undefined
```

- **Applying without a question.** `needsReview(change, proposal)` is a pure export. It is false when the proposal contains only the changed bar, with the dates that the change asked for. The caller then applies at once. In every other case it shows the proposal with status `review`.
- **Stale.** The caller asks for a new preview of the same change and shows it for review, with a `statusText` that says why. It never applies a proposal that the person has not seen.
- **While loading**, the requested dates keep the changed bar at the drop position. The returned bars replace this estimate. A failed preview shows the original dates.
- **After applying** the caller delivers the new rows and removes `proposal` in one update. Undo belongs to the caller's toast.
- **One change at a time.** While `proposal` is set, bars cannot be dragged and the date picker does not open. The caller marks the date cells of the affected bars as pending and makes the other date cells read-only.
- `Timeline` throws `TIMELINE_PROPOSAL_ROW` for a proposed row outside `0..rowCount - 1`, and `TIMELINE_PROPOSAL_BAR` when a loaded row holds another bar or the same bar is proposed twice.

### Drafts (`packages/timeline/src/schedule.ts`)

`draftSchedule` is a pure function from a bar, the moved part, the distance in days and the work calendar to new dates.

- **Moving** a bar keeps its number of working days. Its start goes to a working day.
- **Moving one end** changes only that end. The end goes to a working day and never passes the other end. The shortest bar has one working day.
- An edge that would land on a non-working day goes on to the next working day in the direction of the drag.
- A milestone only moves, to a working day.
- A bar whose dates hold no working day moves by calendar days and cannot be resized.
- The result stays inside `rangeStart..rangeEnd` on the side that moves.

The draft is an estimate for the person who drags. The proposal decides, and can differ.

**First dates.** An item row without a bar can have `unscheduled` with its accessible name. The caller leaves it out when this person may not give the item dates.

- A drag across the row draws a bar from the pressed day to the day below the pointer, in either direction. Both ends move inward to working days. Without a working day between them the days count as they are.
- A drop always is a change, with the ID of the row in `barId` and the part `bar`. A pointer that only moves to another row draws nothing.
- A press without a drag opens the date picker with that day as the start and waits for the end. F2 opens it without dates, at today or in the middle of the visible days. Leaving with one date alone changes nothing.
- While the picker or a proposal is open, a press on an empty row only does what a press anywhere else in the chart does. It closes the picker and starts nothing.
- A finger scrolls the chart. Its tap counts as a press.

### Dragging

- Mouse and pen only. Touch scrolls the canvas, and the detail card offers the dates.
- **Zones.** The last 8 px at each end of a bar resize it, if at least 12 px are left to move it. A narrower bar only moves. An end outside the visible range has no zone. On hover, an editable bar shows a grip at each end, clear of the type edge and the critical outline, and the matching cursor.
- A drag starts after 4 px. Before that, the press is a click and opens the detail card as it does today. A drag closes the card and keeps it closed until the pointer has left the bar after the drop.
- The bar follows the pointer in whole days at every scale. Its old place stays visible as an outline, and a label at the bar shows `formatDraft`. The dependency lines of the bar follow it.
- Near the left or right edge of the pane, the canvas scrolls horizontally. It uses the same edge zone and speed as grid range selection. Scrolling stops at the end of the range.
- Nothing is sent while dragging. Dropping on new dates calls `onChange`. Dropping on the old dates does nothing.
- `Escape`, a lost pointer, a canceled pointer, a new `resultKey` and a bar that is no longer editable put the bar back.

### Dates by keyboard and by single clicks

No action needs a drag.

- `F2` on the active bar opens the date picker of the table at the bar, with the bar's dates. It has the same keys, checks and messages as a date cell. `Enter` calls `onChange`, and `Escape` closes it. Both return focus to the pane.
- The detail card of an editable bar has an **Edit dates** button after its facts. It closes the card and opens the same picker.
- A scheduled bar requires both dates, so the picker omits Clear. A milestone has one date. Its picker shows one field, and picking a day calls `onChange`. `DateRangePicker` gets a `single` mode for this.

### Reviewing a proposal

- Every affected bar shows its proposed place with the `selected` fill and a `primary` edge, and its old place as a dashed `border-strong` outline. The dependency lines follow the proposed places. Their critical and violated looks stay as delivered.
- A strip at the bottom of the timeline shows `statusText`, a **Changes** button, **Cancel** and **Apply**. It is a `region` after the panes in tab order. `loading` and `applying` show a spinner, and `applying` disables the buttons. `failed` uses `destructive-text` and offers only Cancel.
- **Changes** opens a list of the proposed bars with title, struck-through old dates, new dates and reason. An entry with a row moves to its bar, like the links of the detail card, and the list scrolls when it is long.
- `statusText` is announced when it changes. A new status never moves focus. **Cancel** and **Apply** move it to the pane, because the strip goes away. `Escape` in the pane cancels a proposal that is loading, in review or failed.
- The pane shows its outline only when the action that moved focus to it came from the keyboard. This covers drags, links, the date picker, **Cancel** and **Apply**.
- Bars move to a proposed place, and back, in `duration-base`. Every other change of place is instant: new rows, another scale, range or density. The move is instant under `prefers-reduced-motion`. A dragged bar follows the pointer without a transition.

### Stories and tests

- **Story `Reschedule`**: the plan of `Dependencies` with a simulated server that moves successors, a toolbar button that makes the next preview fail, and one that makes the next apply stale. One bar is not editable.
- **Unit tests** for `draftSchedule` (each part, both directions, weekends, holidays, adjusted working days, milestones, range ends, a bar without working days), `needsReview`, the drag state and the assertions.
- **Browser flow in three engines**: move, resize each end, a click that stays a click, a cancel by `Escape`, scrolling at the edge, a narrow bar, the picker by `F2` and from the card, review, apply, cancel, stale and failed.

## T4: dependency editing

T4 adds, changes and removes dependencies between the bars of item rows. Like a date change in T3, every request goes to the server first and shows what would move.

### Backend requirements

- **Preview and apply** for adding, changing and removing a dependency, with the same answer as a date change: every affected bar with its current and proposed dates, and the reason.
- **Refusals with a cause**, such as a cycle or a dependency that exists already.
- **Permission** to link two items for members who may edit both.
- **Search** for items that can be linked with a given item.

### Public API

```ts
type TimelineLinkChange =
  | {
      readonly type: 'add'
      readonly from: string // bar id of the predecessor
      readonly to: string // bar id of the successor
      readonly kind: TimelineDependencyKind
    }
  | {
      readonly type: 'change'
      readonly dependencyId: string
      readonly kind: TimelineDependencyKind
    }
  | { readonly type: 'remove'; readonly dependencyId: string }

type TimelineLinkCandidate = {
  readonly barId: string
  readonly title: string
  readonly typeLabel: string
  readonly typeHue: OptionHue
  readonly disabledReason?: string | undefined // such as "Already linked"
}

type TimelineLinkingLabels = {
  readonly addLabel: string
  readonly kindLabel: string
  readonly searchLabel: string
  readonly searchingText: string
  readonly searchErrorText: string
  readonly noResultsText: string
  readonly actionsLabel: string
  readonly removeLabel: string
}

type TimelineLinking = {
  readonly kinds: readonly {
    readonly kind: TimelineDependencyKind
    readonly label: string
  }[] // what can be created, the default first
  readonly onChange: (change: TimelineLinkChange) => void
  readonly search: (
    barId: string,
    side: 'predecessor' | 'successor',
    query: string,
    signal: SearchSignal,
  ) => Promise<readonly TimelineLinkCandidate[]>
  readonly formatDraft: (
    from: string,
    to: string | undefined,
    kind: TimelineDependencyKind,
  ) => string // the caller turns bar ids into a label using bar titles
  readonly labels: TimelineLinkingLabels
}

// TimelineScheduling
readonly links?: TimelineLinking | undefined

// TimelineProposal: `change` is a TimelineScheduleChange or a TimelineLinkChange.
// TimelineDependency and TimelineBarLink
readonly editable?: boolean | undefined
readonly proposed?: boolean | undefined // TimelineDependency only
```

- `kinds` includes `finish-to-start` and may include `finish-to-finish`, once each. Either may come first. Other lists throw `TIMELINE_LINK_KINDS`.
- **One review for both.** A link change uses the proposal, strip, keys and rules of T3. `needsReview` is false for a link change when the proposal has no bars. The caller then applies at once.
- **During a proposal** the caller passes the dependencies as they would be, with `proposed` on an added or changed line. A removed line is left out.
- `editable` on a bar allows linking as well as rescheduling it.

### Dragging a link

- Mouse and pen only. Hovering an editable bar shows a round handle 6 px after its end, with a 16 px target that never covers the resize zone. All kinds that can be created start at the end of the predecessor, so there is one handle.
- A drag draws a line from the handle to the pointer. Over another editable bar, the line snaps to it: to its start on the first half, and to its end on the second half if `kinds` has `finish-to-finish`. A milestone has one side. The target bar gets a 2 px `ring` outline, and a label shows `formatDraft`. The label grows to 22.5 rem, and longer text wraps.
- The bar itself, bars that are not editable and bars already linked to this one in either direction are no targets. The pointer shows `not-allowed` over them.
- The calendar scrolls near all four edges, faster closer to the edge.
- Dropping on a target calls `onChange`. Dropping elsewhere, `Escape`, a lost or canceled pointer and a new `resultKey` end the drag without a call.

### Without a drag

- The detail card of an editable bar has an **Add** button beside the labels of both lists. It opens a picker with `search`, the kinds as a segmented control, and the disabled reason under candidates that cannot be linked. Picking one calls `onChange`, closes the card and focuses the pane.
- The filter is a combobox. Typing highlights the first match. The arrow keys move the highlight, including to disabled items. The reason is the disabled item's accessible description. Enter picks the highlighted match, or the first enabled match if there is a query and no highlight. Neither Enter nor a click can pick a disabled item or an earlier result during a search. Changing the kind above the list keeps the query, results and highlight.
- Every editable link in the card has a menu with radio items for the kinds and **Remove**. The item matching `TimelineBarLink.kind` is checked. If the kind is absent, none is checked. Choosing the checked item closes the menu without a request.
- Lines never take the pointer. A dependency is changed from the card of either bar.

### Drawing

- The dragged line and a `proposed` line use the highlighted look of T2. The dragged line is straight until it has a target, then it is routed. Proposed lines cross the window even when neither end is mounted.
- The handle is an 8 px `card` circle with a 2 px `primary` edge. A 1 px `card` surround keeps the edge distinct on the active row. It shows on hover and while dragging. The calendar leaves one target width after the last day.

### Stories and tests

- **Story `Linking`**: the plan of `Reschedule` with linking, a pair that the server refuses as a cycle, and one link that is not editable.
- **Unit tests** for the targets, the side of a drop, the drag state, `needsReview` with link changes, and the new assertions.
- **Browser flow in three engines**: add by dragging to both sides, scroll down while dragging, cancel, add through the picker with the keyboard, check and change the kind, remove, and a refusal.
