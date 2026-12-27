# Aster Web components

This document lists every component the product needs, splits them into layers and build batches, and fixes the API of each batch before it is built. Visual rules come from [the design system](design-system.md), and package rules from [`packages/ui/AGENTS.md`](../packages/ui/AGENTS.md). This document adds the inventory and the per-component contracts.

## Layers

| Layer       | Lives in                           | Contains                                                                                   | May use                                           |
| ----------- | ---------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Foundations | `@aster/tokens`, `@aster/ui/icons` | Tokens, icons, `TypeIcon`                                                                  | Nothing else                                      |
| Primitives  | `@aster/ui`                        | Generic controls and displays with no product meaning                                      | Foundations, Base UI                              |
| Composites  | `@aster/ui`                        | Reusable product patterns built from primitives: table, field list, node graph, board card | Primitives                                        |
| Shell       | `@aster/ui`                        | App frame regions: rail, sidebar, page header, detail drawer                               | Primitives, composites                            |
| Screens     | Domains                            | Data, routing and composition                                                              | `@aster/ui` public API and layout primitives only |

Lower layers never import higher ones. A screen never adds visual styling; if it needs a look, a `ui` component or variant gets it first.

## Conventions for every component

- **One component family per file**, kebab-case file name, named exports, exported from `packages/ui/src/index.ts`.
- **Base UI first.** If Base UI has the primitive (tabs, checkbox, avatar, menu, popover, tooltip, select, switch, toast, drawer), wrap it. Never hand-roll focus management, roving tabindex, dismissal or positioning.
- **No copy inside `ui`.** Every visible or accessible string is a prop supplied by the caller from i18n. Labels needed for accessibility are required in the type, not optional.
- **Derived data.** Only the Avatar fallback leaf may use `translate="no"` for a person’s derived initial. Keep the full name accessible.
- **Formatted copy.** Callers supply localized formatting for visible text such as `+N` and `99+`, separately from accessible labels.
- **Semantic props only.** `variant`, `size`, `tone`, `hue` and slot content. No `className`, `style`, `classNames` or prop spreads on domain-facing components.
- **Controlled state** uses Base UI naming: `value` / `onValueChange`, `checked` / `onCheckedChange`, `open` / `onOpenChange`. Uncontrolled use takes `defaultValue`, `defaultChecked` or `defaultOpen`.
- **Sizes** use the control scale names (`xs`, `sm`, `md`, `lg`, `xl`) or the sizes the design system names for that component.
- **States** are styled through the Base UI data attributes listed in `packages/ui/AGENTS.md`. Never mirror primitive state into React state to add classes.
- **Static classes.** Every class string is static so Tailwind can see it. Hue and size maps are cva variants or `compoundVariants`, never string concatenation.
- **Every component ships with:**
  - a story file in `apps/storybook/src/<name>.stories.tsx` showing every variant in both themes and both locales, with a play test for each interaction;
  - unit tests in `tests/unit/` for any pure logic (hashing, formatting, overflow);
  - an entry in this document's inventory with its status.

## Inventory

Status: **done**, **batch N** (scheduled), or **later**.

### Primitives

| Component             | Purpose                                                           | Base UI      | Status |
| --------------------- | ----------------------------------------------------------------- | ------------ | ------ |
| `Button`              | Text button: primary, secondary, outline, ghost, destructive      | Button       | done   |
| `IconButton`          | Icon-only button with a required label                            | Button       | done   |
| `Input`               | Single-line text field                                            | Input        | done   |
| `Textarea`            | Multi-line text, autosize                                         | —            | done   |
| `Checkbox`            | Checkbox with indeterminate state                                 | Checkbox     | done   |
| `RadioGroup`          | Single choice in a list or cards                                  | Radio        | done   |
| `SpaceIconPicker`     | Wrapping square radio tiles for space icons                       | Radio        | done   |
| `Switch`              | Immediate setting, or one of the fields of a `PageForm`           | Switch       | done   |
| `PageForm`            | Fields on a page that are saved together                          | —            | done   |
| `BlockForm`           | The same in one block, among other blocks of a page               | —            | done   |
| `Select`              | Single choice from a short list                                   | Select       | done   |
| `SearchList`          | Searchable choices inside an open popover                         | Combobox     | done   |
| `SearchSelect`        | Single and multi choice of options or people, with search         | Combobox     | done   |
| `Tag`                 | Option value tag, subtle or solid, optional remove                | —            | done   |
| `CountBadge`          | Numeric count, destructive or neutral                             | —            | done   |
| `StatusDot`           | Small hue dot paired with text                                    | —            | done   |
| `Avatar`              | Person avatar with image or tinted initial                        | Avatar       | done   |
| `AgentAvatar`         | Agent avatar, inverts with theme                                  | —            | done   |
| `AvatarGroup`         | Overlapping avatars with `+N`                                     | —            | done   |
| `Tabs`                | View tabs (header), section tabs (drawer) and segmented mode tabs | Tabs         | done   |
| `ViewBar`             | Named views with searchable overflow                              | Tabs         | done   |
| `QuickFilterChips`    | Independent on/off filters beside search                          | Button       | done   |
| `ListFilterChips`     | The same filters above a list, in the column of its rows          | Button       | done   |
| `Tooltip`             | Hover and focus hint                                              | Tooltip      | done   |
| `Menu`                | Action menu, context menu                                         | Menu         | done   |
| `Popover`             | Anchored floating panel                                           | Popover      | done   |
| `Dialog`              | Modal dialog                                                      | Dialog       | done   |
| `ConfirmDialog`       | Confirm a single action                                           | Alert dialog | done   |
| `Toaster`, `useToast` | Result of an action that its own place does not show              | Toast        | done   |
| `Separator`           | Divider                                                           | Separator    | done   |
| `Skeleton`            | Loading placeholder                                               | —            | done   |
| `Spinner`             | Inline progress                                                   | —            | done   |

### Composites

| Component                                                      | Purpose                                                                                        | Status |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------ |
| `MetricCard`                                                   | Label plus metric value, optional risk tone                                                    | done   |
| `MetricCards`                                                  | A named row of metric cards, two in a row where it is narrow                                   | done   |
| `FactLine`                                                     | A state, a few short facts and an action above the content of a page                           | done   |
| `ProgressBar`                                                  | How much of something is done. The text beside it says the same                                | done   |
| `TrendChart`                                                   | [Counts over the days](#trendchart-trend-charttsx) as lines, with a line to aim at             | done   |
| `MetricChart`, `MetricGrid`, `MetricTile`                      | [Charts and their table view](design-system.md#metric-charts) in responsive cards              | done   |
| `AmountChart`                                                  | [Amounts of each day](#amountchart-amount-charttsx) as bars, against what fits                 | done   |
| `PlainTable`                                                   | A small table of numbers, such as those of a chart. It has no controls                         | done   |
| `ActionList`                                                   | Bordered row list with a link, a trailing action, busy/error state and focus recovery          | done   |
| `LoadMore`                                                     | Brings the next part of a list. After the last part a short text takes its place and the focus | done   |
| `OrderedList`                                                  | Things in an order that people set by hand, each with an action and a way to remove it         | done   |
| `EntryIcon`                                                    | The symbol of an entry in the navigation of a project                                          | done   |
| `NoticeBar`                                                    | Says that something on the page waits for a decision, and offers it                            | done   |
| `FormGroup`                                                    | Controls of a form that belong together, below one label                                       | done   |
| `FormValue`                                                    | A field of a form that shows its value and cannot be changed                                   | done   |
| `Block`                                                        | Card with title, actions and body, for workbenches and space home                              | done   |
| `ViewToolbar` (`@aster/view-query`)                            | [Filter panel, groups, chips and search](view-query.md)                                        | done   |
| `FilterChip`, `SearchField`                                    | Removable filter button and debounced search input                                             | done   |
| Sort and group controls, `ReorderList`                         | Order and group results                                                                        | done   |
| `EmptyState`                                                   | Empty view with art, text and action                                                           | done   |
| `Field`, `FieldList`                                           | Label column and inline-editable value                                                         | done   |
| `TextSection`                                                  | A longer text under its title, with its editor in place                                        | done   |
| `TextEdit`, `ItemTitle`                                        | [Text that is edited in place](#text-edit-and-item-title-text-edittsx)                         | done   |
| `ViewFrame`                                                    | Toolbar, view and optional footer that fill the page                                           | done   |
| `@aster/grid` and grid parts                                   | Virtual grid, text and picker editing, selection, resizing, groups and trees                   | done   |
| `SplitPane`, `SplitPaneMenu`                                   | Resizable split container (`--pane-width`) with pointer drag, keyboard separator and menu      | done   |
| `@aster/timeline` and timeline parts                           | Timeline and Gantt beside `Grid`, schedule and dependency editing, packed lanes, scales        | done   |
| `NodeFlow` (`@aster/node-flow`)                                | [Workflow graph and selection](node-flow.md)                                                   | done   |
| `NodeCard`, `NodeOwners`                                       | Actions, fields and confirmations                                                              | done   |
| `Board` (`@aster/board`) and board parts                       | [Reading, selecting and moving cards](board.md)                                                | done   |
| `Calendar` (`@aster/calendar`) and calendar parts              | [Items on the days of a month or a week](calendar.md)                                          | done   |
| `CommentThread`, `ReplyList`, `ReactionList`, `ReactionPicker` | [Replies and reactions](activity.md#reactions-and-replies) of a comment                        | done   |
| `FileList`, `FileSection`, `FileField`                         | [Files](work-items.md#files) with their size, progress and failure, in an item and in a form   | done   |
| `FileViewer`                                                   | A picture or a PDF of an item over the page, with the files around it                          | done   |
| `FileButton`, `FileDrop`                                       | Take files from the chooser and from a drop                                                    | done   |
| `ActivityFeed`                                                 | [Activity of a work item](activity.md) with comments, changes and groups                       | done   |
| `MarkdownText`                                                 | [Markdown text](markdown.md) of a comment, with mentions, tables and code                      | done   |
| `CommentComposer` (`@aster/editor`)                            | [Writes and corrects a comment](editor.md), with formats, links and mentions                   | done   |
| `TextEditor` (`@aster/editor`)                                 | [Writes a longer text of an item](editor.md#text-of-a-field), with headings                    | done   |
| `AgentRunPanel` and its parts                                  | [The run of an agent](agent-run.md) with a plan, question, log and controls                    | done   |
| `Breadcrumb`                                                   | Drawer and page breadcrumb                                                                     | done   |
| `WorkItemsPage` (`@aster/work-items`)                          | [The work item page](work-items.md) with table, Gantt chart, board and drawer                  | done   |
| `SignInPage`, `InvitationPage` (`@aster/identity`)             | [The pages before the product](entry.md)                                                       | done   |

### View filters

The APG toolbar has one tab stop. The chip face follows the button pattern. Its adjacent pointer action has a keyboard equivalent on the face (Delete or Backspace). The searchbox keeps editing keys except ArrowLeft at the start. Trailing actions stay outside the toolbar. The panel is a non-modal dialog. Nested comboboxes and the date picker close first.

Use `FilterChip` with `field`, `text`, `removeLabel` and `onRemove`. Set `invalid` for an unavailable choice. `SearchField` takes a label, `clearLabel`, placeholder, value and `onValueChange`. Its optional `onExit` handles Escape when empty. `Popover` defaults to `size="popover"`. Use `size="panel"` for filters or `size="order"` for a shorter row of controls. Both keep actions outside the scrolling list. `createSearch`, `SearchSignal` and `useChoiceSearch` share cancellable searches between the grid and the panel. A `SearchSelect` may supply `search.local` for an immediately available choice above the remote matches, and `search.note` to say above the list why no choice can be added.

### ReorderList

`ReorderList` takes `items` with a stable `id` and a localized `name`. It calls `renderRow` for each item and reports the new array through `onReorder`. Set `disabled` on an item to disable its grip. Supply the grip name, menu actions and position announcement through `labels`.

Set `tall` for items that take several lines. The row aligns at the top. The grip sits in the center of a box as tall as a small control, so it lines up with a `FormGroup` label and its action. Each row includes 8 px of padding above and below its content. This leaves 16 px between items and includes that space in the height measured for dragging. See the `Tall` story in `UI/ReorderList`.

The grip follows the APG menu button pattern. Click, Enter or Space opens Move up and Move down. ArrowUp and ArrowDown move the row directly so repeated moves keep focus on the grip. Dragging near an edge scrolls the list. Escape cancels a drag.

### DateRangePicker

The controlled picker follows the APG date picker dialog and grid patterns. Mount it with an anchor, localized labels, a work calendar, today, a week start and the two input strings. Keep both strings in the caller, including partially typed dates. `parseDateRange` validates civil dates and order. `DateRangeTrigger` provides a standalone anchor. Pass it `open`, so it announces its state and a second press closes the picker. The dialog is non-modal so a press outside can move focus to another control.

Focus starts in Start. Tab visits End, the previous and next month controls, one day and Clear when enabled. Alt+Down jumps from either field to the day. Arrows move by day or week, Home and End move within the week, and Page Up and Page Down move by month or by year with Shift. A click or Space picks without closing. With `whole` the picker takes both dates or none. It begins with the end when only the start is there, and Enter goes to the date that is missing. With `commitOnPick`, choosing a valid end date also requests commitment. Use it where the picker opens from a single click, as in a `Field`. On a day, Enter on the start side advances to the end side, and Enter on the end side requests commitment. In either field, Enter requests commitment. Escape cancels. A picker outside a grid closes when the focus leaves it and drops dates with an error. `DateField` calls `onChange` once, with the final dates. In a grid, Tab across a boundary commits a valid edit and moves one cell.

For one date, set `single` and pass an empty `endText`. The picker shows only Start and skips End in the tab order. Clicking a day or pressing Space or Enter on it requests commitment immediately. The `Single` story shows this mode.

`presets` adds ready ranges before the fields. They are one stop in the tab order, and the arrow keys move between them. A press takes a range and requests commitment.

`RangeControl` puts the picker into the toolbar of a chart: a button with the chosen dates, steps to the time before and after, and a button that clears them. The caller decides how far a step goes. `refuse` gives the reason why a range cannot be shown, and the picker stays open with it.

`StepSlider` chooses one of a few named steps in a fixed order, such as the zoom of a chart. It has a slider and a button at each end. The story `UI/Chart controls` shows both.

### Grid

`opened?: { readonly id: string; readonly index: number }` marks the matching row with `aria-current` and a 2 px line in the first pinned cell. Selection keeps its fill. As on a selected row, hover changes nothing on an open one. `focusRef?: Ref<HTMLElement>` points to the table. The Opened stories use `useListFocus` from `@aster/ui` to attach this ref and return focus.

The UI/Grid stories exercise the parts together. `GridFrame` shows the caller's `emptyText` for zero rows. The leading column has a select-all checkbox, a 40 px minimum and room for the measured largest formatted number. The frozen region reserves 96 px for scrolling columns. A narrow frame scrolls around the minimum table width. Option slots allow 80 px per tag, a 4 px gap and 40 px for overflow when needed. Group toggles expose their expanded state on the button in a flat grid. Tree rows expose it on the row as well. Loaded titles use a body `th`, and unloaded rows contain ordinary cells with skeletons. Menus use `gridRef` to return focus to the table.

`@aster/grid` exports `Grid`, `GridProps`, `GridSelection`, `isSelected`, `selectedCount`, `GridBulkBar`, `GridColumn`, `GridColumnEdit`, `GridTextEdit`, `GridDateRangeEdit`, `GridDateRangeValue`, `GridDatesConfig`, `GridColumnWithoutDateRange`, `GridCommonProps`, `GridEditingProps`, `GridOptionsEdit`, `GridPersonEdit`, `GridOptionChoice`, `GridPerson`, `useGridSearch`, `isImeKeyEvent`, `GridEditLabels`, `GridOptionsEditLabels`, `GridPersonEditLabels`, `GridCellCommit`, `GridCellStatus`, `GridCommitErrorContext`, `CellContent` and `DisplayRow`. See [the grid contract](grid.md) for the server-ordered display window and key bindings. Table 9.3.1 supplies column sizing, pinning and row selection. Virtual Core 3.21.0 publishes immutable snapshots through `useSyncExternalStore` for rows and unpinned columns. The range callback receives a zero-based half-open interval with overscan. A detached active cell stays mounted outside that interval.

- Pass `selection` as explicit ids or the whole result with exceptions. `itemCount` excludes groups. `rowIds` resolves the item ids in a half-open display interval for Shift-click across unloaded rows. Clear a whole-result selection when changing `resultKey`.
- Pass `bulkBar` with a toolbar label, count text, actions in priority order and labels for More and Clear. Set `busyText` while an action runs. The APG toolbar has one tab stop. Use the arrow keys, Home and End to move, and Escape to return to the table. The `Bulk` story holds interval requests until **Release IDs**, even after cancellation. **Finish export** ends the busy state. In `Editable Schedule` the toolbar spans the whole timeline frame.
- The `Ranges` story shows selection across groups and pinned columns as rows load. `GridCell.range` marks the four edges and sets `aria-selected`. The active cell anchors the range. While several cells are selected, the grid hides active and hover hints. Collapsing the range clears the live region silently. `rangeLabels` supplies the size and copy announcements, and `GridColumn.copyText` can override the displayed text for copying. `useEdgeScroll` scrolls both axes during a drag. `useGridClipboard` handles document copy, cut and paste events while the table has focus. `useRangeAnnouncement` waits for 400 ms of inactivity.
- The `Clipboard` story shows batch edits, separate owner and reviewer lookups, unreadable input, skipped cells and caller-owned undo and redo. A late paste skips changed cells and preserves a newer selection. The 14 × 14 px fill handle repeats a range or a single editable cell. It stays hidden in the timeline and during editing. Use `Ctrl` + `D` to fill down from the first row. `GridFrame` shows a cancellable status after 300 ms of name lookup. Editors and batch actions use the same validation and send one `GridCommit`.
- `GridRoot`, `GridHeader`, `GridBody`, `GridRow`, `GridCell` and `GridSpacer` own native table markup. The focusable table exposes `grid` or `treegrid` and the active descendant. Use `tree` to identify a hierarchy across unloaded windows. Every tree item supplies authoritative one-based `posInSet` and sibling `setSize`, including leaves outside a complete window. The scrollport is 30 rem high by default. A standalone grid with `fill` takes its container’s height. Group rows use 2.75 rem and a single cell with `aria-colspan`. Rows and headers have implicit roles. Pass the visible column title as `GridCell.headerLabel` to name the header separately from its menu and resize value.
- In `UI/ViewToolbar` → `WithGrid`, click a header label or press Enter on it to replace the sort. Use Shift+Enter for the column menu. The first sort shows an arrow. Group rows indent by level.
- `GridHeaderLabel`, `GridCheckbox`, `GridToggle`, `GridIndent`, `GridValue` and `GridCount` render the content. `GridHint` uses a shared Base UI tooltip for full values on hover and active cells. Its button stays outside the tab sequence. Links open once on a click on the text, Enter or assistive click. Pressing cell padding only activates the cell. Right and Left expand and collapse linked parents. Leaves reserve the disclosure slot. `GridToggle` rotates a single `ChevronRight` 90° when expanded (`duration-base ease-enter`). `GridHeaderLabel` rotates a single `ArrowUp` 180° for descending sort (`duration-fast ease-enter`). Checkbox and Menu accept `inGrid` to keep their triggers outside the tab sequence; under `can-hover`, the `inGrid` column menu trigger rests at `opacity-0` and reveals on header hover, active header cell (`data-active`) or open menu (`data-popup-open`).
- The first pinned column combines the checkbox with the optional one-based row number. The title comes next, followed by any additional pinned columns. Supply `selectAllLabel`, `formatRowNumber`, `formatCount` and a separate pluralized group `countLabel`. Pass localized `overflowText` and `overflowLabel` for option overflow. Only Avatar marks a derived initial with `translate="no"`.
- `ResizeHandle` captures its own pointer and previews a bounded width until release. On a header, F2 focuses the active column's separator or the title separator from the leading column. Left and Right adjust by 8 px, or 32 px with Shift. Home and End set the minimum and maximum. Enter and Escape restore grid focus. Enter on the active column header opens its menu, which adjusts by 8 px and returns focus to that header. Ctrl+Home returns to the first column header. F2 reveals the separator and keeps it in view. Escape cancels an active drag. Supply `resizeLabel`, `resizeMenu`, `narrowLabel` and `widenLabel`.
- The Editable story demonstrates the APG data grid editing model. F2 edits a writable body cell. Enter opens a linked title or edits an ordinary text field. Use the trailing `GridEditAffordance` pencil to edit a title with the pointer. `GridTextEditor` takes focus from the table, preserves composition text, and describes invalid input with a scoped message. Escape discards the draft. Tab commits and moves one cell within the row. A second Tab leaves the grid.
- The Pickers story uses `GridPicker`, an editable APG combobox with a listbox popup in the Scope host. Open it with Enter, F2, the trailing chevron or a printable character. Typing filters option labels or requests people. Use the arrow keys and Enter to pick. A single pick commits immediately. Multiple picks stay in order until close. In an empty filter, Backspace removes the last chip and Delete clears the selection when clearing is allowed. Escape commits a valid multiple selection and discards an invalid one. Tab and Shift+Tab commit and move one cell. The grid handles these exit keys to preserve its single tab stop.
- Supply `editLabels.options` or `editLabels.person` for each picker in an editable grid. Person searches receive a cancellation signal. The list retains its previous results while a new request runs. A failed search leaves the filter open. A measured boundary excludes the sticky header and any pins covering the edited column. Scrolling the anchor out of view hides the popup while preserving focus and the next key reveals the cell.
- A `person` cell accepts an image source. A `people` cell uses `AvatarGroup` with a group name and localized overflow text. Agents use `AgentAvatar` throughout.
- The caller updates the value synchronously, supplies `cellStatus`, and rolls back failed writes. `GridPendingMarker` names the pending state. `GridErrorMarker` and `GridHint` expose the failure, and the frame announces it even after navigation. Hold saves to inspect pending cells, then release them to settle. Fail next save applies to one changed value.
- `useGridMetrics()` supplies the header and row sample refs for Core observation. The adapter subtracts sticky areas from the viewport and publishes only current-count ranges. `useDensity()` reads the nearest Scope density and the grid remeasures on change. `useGridFocus()` and `useHandleFocus()` expose the corresponding ref and a focus callback without moving DOM operations into the renderer.

- Editable date columns require `dates`. Embedded grids receive today and the work calendar from Timeline. Supply only the locale, week start and labels in `TimelineGridDatesConfig`.

### NodeFlow

`@aster/node-flow` exports `NodeFlow`, `NodeFlowProps`, `FlowNode` and `FlowEdge`. Pass the definition in order, the selected id as `value` and its card as children. Supply the list label, state text for each tab and a `follows` formatter for predecessor names. The [workflow contract](node-flow.md) gives the types and layout rules.

The graph follows APG Tabs with manual activation. Left and Right move in column order. Home and End go to the ends. Enter or Space selects. If the selection changes while focus is in the panel, focus moves to the new tab to prevent a repeated press on the next action.

`FlowFrame` owns the scroll area, tab list and panel. It centers a tab by scrolling only the graph sideways. The first paint is still. Marks animate on state changes and the card fades on selection changes. The frame centers the rows of each column and draws each edge from its `FlowSegment` coordinates. `FlowTab` shows the mark, name and hint. Use `NodeFlow` to compose these parts.

### NodeCard and NodeOwners

`NodeCard` takes a name, state tag, optional note, blocker, primary action and menu. The heading defaults to level 2. Set `level={3}` under the item title in a drawer. The name truncates first. Its tab hint gives the full name and state. Omit the action when the user cannot complete this node. While a request runs, set `action.pending` to the spinner label. For a missing prerequisite, set `action.unavailable` to the reason. Both keep the button focusable and ignore presses.

Pass a `FieldList` as children. In an owner field, give `NodeOwners` a list of ids and people, optional confirmation text per person and an empty label. Supply progress only when everyone must confirm. UI/Workflow shows the four examples and a delayed response.

### ConfirmDialog

Use the APG Alert Dialog pattern for a decision that must be made before work continues. Control `open` with `onOpenChange`. Ask a question in `title`. Say what changes and what stays in `description`. Give both buttons clear verbs with `cancelLabel` and `confirmLabel`.

Both `ConfirmDialog` and `FormDialog` announce the description when they open. Descriptions preserve line breaks and scroll when space is tight, keeping the buttons in reach.

The last button confirms. It gets focus for the default primary tone. For `tone="destructive"`, cancel gets focus. Tab stays inside. Escape or cancel closes the dialog. A press outside leaves it open. Use `returnFocus` for a persistent target when the opener disappears.

Close in `onConfirm` for an immediate action. When the action takes the opener away, close in `onConfirm` and act in `onClosed`, because the focus is back by then and can move on with the content. For a delayed reply, set `pending` to the busy label. Both buttons and Escape are blocked. Clear it on refusal and pass `error` for an alert above the buttons. See UI/Confirm dialog.

### FormGroup

`FormGroup` gives related controls a shared `label` and an optional `error` below them. Pass an `action` as a React node to place a control at the right of the label. The line takes the height of the control and centers both vertically. Only the label names the group. The fields below use the full width, including the space under the action.

### FormValue

`FormValue` stands in a form for a control that nobody can use at the moment. It keeps the label and the height of a control, so the form does not jump when the field closes. The value is text or read-only content. Use it instead of a disabled control when the value is worth reading: its text keeps the full contrast, and a screen reader finds it below the label. Without a value it shows `emptyText`.

### FormDialog

Use it for a few fields that a step needs before it goes on. The children are the fields, and the caller keeps their values. Set `tone="destructive"` for a destructive confirmation form. Show what is wrong with a field only after the first `onSubmit`, and move the focus to it with `focusRequest`. `Enter` in a field of one line sends the form. `beside` stands next to the buttons, such as a checkbox for making several in a row. The caller then keeps the dialog open, empties what differs, moves the focus to the first field and says in `done` what came of the last one.

A press outside leaves the dialog open, because it could throw away what a person wrote. While `pending` is set, nothing closes it. After a refusal pass `error` and keep the values. When the fields themselves have to load, put a `FormSkeleton` in their place and set `blocked`: the form cannot be sent then, and a person can still close it. `DateField` takes `form` to show its label and its error like the other fields. Pickers and menus inside open above the dialog. Pass `returnFocus` when the opener can disappear, such as a field that nobody can edit any more. See UI/Form dialog.

When the steps of a dialog are components with a state of their own, put one `FormDialogSteps` around them and let each return a `FormDialogStep`. The dialog then opens and closes once. With a `FormDialog` in each step, the leaving one would give the focus back to the opener while the next one is on the screen.

### Agent run

Place `AgentRunPanel` above the activity in the detail drawer. Set `level={3}` under the item title. The heading names the section and the state tag announces changes. The name truncates first. Pass the origin and optional localized progress, without a separator. The panel keeps a decorative dot with the origin when the line wraps. Use `action` for Pause, Resume or Run again and `menu` for other permitted actions. Pending and unavailable actions keep focus. If a run update removes the focused control, the heading gets focus. Leave focus alone if the person moved it or it was outside.

- `AgentPlan` takes ordered steps with stable ids and a spoken state for each. Set `activity` to `waiting` for a yellow clock or `paused` for a pause mark. Only `working` (the default) spins. The APG disclosure keeps the last completed step visible.
- `AgentQuestion` takes plain text and either a note or a controlled answer. Keep the draft until the server accepts it. While sending, set `pending`. Return an error in `answer.error`. The optional `answer.hint` describes the field and shows the shortcut beside the button. For a viewer who cannot answer, name the person who can in the state and note.
- `AgentLog` is a controlled APG disclosure. Start with `open={false}`. Supply entries in time order and keep their ids when prepending history. The named scroll region accepts keyboard focus. Longer entries have their own disclosures. Unchanged entries skip rendering on append. Latest returns focus to the region and resumes following.

For cancellation, use a destructive `ConfirmDialog`. Pass the menu trigger ref to `returnFocus`. If the button that opened a dialog is gone when it closes, the page takes the focus.

See [the run contract](agent-run.md) for props and keys. UI/Agent run shows all eight states and a live example.

### Activity feed

Place `ActivityFeed` at the end of `DetailDrawer`, or render it as a plain ordered list outside a pane. Pass comments, changes and groups oldest first with stable ids. `ActivityFeed` reads the viewport from `PaneScroll` through context and shares its reading-position and focus-recovery helpers with `AgentLog` and `AgentRunPanel`.

- Each comment is an `article` named by its author. Long names truncate before the timestamp and menu. Comment bodies wrap long words and addresses without widening the frame; wide blocks such as code scroll on their own while the surrounding text stays in place. Sending replaces the timestamp with a small `Spinner` and hides the menu. Failed comments announce the reason once and keep their text with small ghost actions.
- Each change shows a 16 px mark (`Bot` for agents, `Zap` for automation, or its `icon`), keeps the timestamp with the last part when wrapping, and shows `time.full` in a hover tooltip and for screen readers. Values with a `hue` render as `Tag`; values longer than 200 px truncate and reveal their full text on hover and focus, while uncut values carry no `tabIndex`.
- Groups follow the APG disclosure pattern, start closed, open single changes indented to the text edge, keep their open state when more changes arrive under the same id, and hold the pressed trigger in place even at the end of the pane.
- Reading position follows four rules shared with `AgentLog`: feed growth (new entries, growing text, failure rows) follows only when at the end and otherwise holds the first visible entry; toggling a disclosure inside the feed holds the pressed control; height changes outside the feed leave scroll alone while the feed start is visible and hold the first visible entry once the start is above the viewport; prepending older entries holds the first visible entry even when at the end. Entries after the last known id count as new even if another entry was removed in the same update; pass a new `key` when switching filters so the feed starts fresh without a count. Each new `reveal` object scrolls its entry into view once present and highlights comments when `marked`. When an update removes a focused control inside the feed, focus moves to the list without scrolling.

See [the activity contract](activity.md) for props and states. UI/Activity shows the drawer feed, all states, empty state and render memoization.

### Markdown text

Show the text of a comment with `MarkdownText` from `@aster/markdown`, for example as the `body` of an `ActivityComment`. Pass the text as it is stored, `mention` to look up a member by id, and the localized `labels`. The text can come from anybody: it never becomes HTML and loads nothing. `parse` and `write` give the editor the same tree and turn it back into Markdown.

The parts with colors, such as `CodeBlock`, `TextTable` and `Mention`, live in `packages/ui/src/text-parts.tsx`. See [the contract](markdown.md) for the dialect and the limits. UI/Markdown text shows a report of an agent, all blocks, and hostile text.

### Comment composer

Put `CommentComposer` from `@aster/editor` in the footer of a detail drawer, and into the `body` of an `ActivityComment` while a person corrects it. Keep the draft with its item and pass the id of the item as `key`. `candidates` are the members and agents that a comment may name. The entry is small and loads Tiptap when it is shown.

Its frame, bar, link field and list of people live in `packages/ui/src/composer-parts.tsx`. See [the contract](editor.md) for the keys and the limits. UI/Comment composer shows it at rest, with every format, at the limit, and in a feed.

### Text section

Show a longer text of an item with `TextSection`: `title`, the formatted text as `children`, and `emptyText` when there is none. `edit` adds a pencil after the title, which shows with the pointer or the focus in the section and always on a touch screen. An empty section is one wide button. While a person writes, pass a `TextEditor` as `editor`; it stands in place of the text. Afterwards the focus goes back to the button. `delivery` says that the text is on its way, or why the server did not take it, with the actions that help. An `ActivityComment` uses the same `Delivery`. UI/Text section shows all states.

### Board

`opened?: string` marks the card or its collapsed strip or lane header with `aria-current`. `focusRef?: Ref<HTMLElement>` follows the active listbox or header. The Opened and OpenedLanes stories put navigation in the footer of `ViewFrame`.

`@aster/board` exports `Board`, `BoardProps`, `BoardColumn`, `BoardLane`, `BoardCard`, `BoardFact`, `BoardLabels`, `BoardList`, `BoardTargets`, `BoardMove` and `BoardMovingLabels`. The [board contract](board.md) covers the result, selection, moves and keys.

The UI/Board stories show reading, loading and a narrow board. `Moving` uses manual order and `MovingSorted` sorts by estimate. In `WithToolbar`, a move changes the first grouping field, or Status when there is no group. Try moving WEB-3 to In review to see a refusal after the drop. Blocked shows its reason before the drop.

- When moving is enabled, M and the context menu open the APG menu for the active card. In manual order, Alt+Up and Alt+Down move it one place. The listbox keeps the moved card active.
- `BoardFrame` holds the horizontal scroller and the grid's `BulkBar`. Each `BoardColumnFrame` opens as an APG multi-select listbox or folds into a muted button with an upright count and a vertical title. The title truncates before the count. Above the limit, the count has the same hint and spoken label. The `FoldHorizontal` button appears on column hover or focus and stays visible on devices without hover. An empty column uses it for keyboard navigation and has no listbox.
- `Swimlanes` and the second grouping in `WithToolbar` use `BoardHeadings` and measured `BoardLaneFrame` groups. Each nonempty open `BoardCell` has a listbox. Its options flow in order. `BoardMore` follows the listbox and focuses the first new card. Lane disclosures and Show more share the tab stop of the board. From a card, Shift+Tab reaches the lane Add button and then the active column controls. `BoardSpace` reserves the space of unmounted lanes and columns.
- `BoardTrack` holds the measured `BoardOption` cards. One listbox at a time takes focus. Left and Right cross columns at the same height. Ctrl+A selects across columns. Enter opens the active card. These extensions keep the board one keyboard stop. The checkbox is a pointer target for the same action as Space. Search belongs to the toolbar, so the list has no typeahead.
- `CellValue` in `@aster/ui` draws cells for both the grid and the board. The title gets two lines and a hint when clipped. Facts wrap. Each fact supplies a field name, an icon and content. Its hint and the option name include the field and value. Text, dates and numbers show the field icon. A hidden person field uses `undefined`. An unassigned card uses `null` and shows a dashed circle with `User` and the unassigned label. The person’s name shortens before the note.
- `GridCheckbox` uses `leading` on a card to align the box and its pending spinner with the title. Shift-click requests the IDs of the whole interval if any card is missing. Shift with an arrow stops at the last loaded card.

### Timeline

Item rows accept the grid's `opened` and `focusRef`. Both panes mark the same row. The line stays at the start of the visible pane. Focus returns to the grid when visible and to the chart when it stands alone. Lane timelines have no open item. With `onOpen`, a press on a bar or `Enter` opens the item, and the card shows on hover or with `Space`. A bar that was dragged does not open. A bar with `color` is filled with it. When the color stands for a field and not for the node, `color.field` puts its name and value on the card. A lane timeline with `formatLoad` keeps a strip at the bottom of every lane. A lane with `load` shows its planned work there against the time of each day.

Set `fill` when the timeline takes the height of its parent. Without it the timeline is 480 px high. With `startAtToday` the first view shows today at one third of the width, and so does each other range. A range without today starts at its first day. Otherwise the first view starts at `rangeStart`. Another scale goes on around today if it is in view, or else around the day in the middle. Set `rangeId` when the ends of the range follow the scale. A range that is shorter than the chart fills it: the days get wider than the scale asks for. `onShowToday` keeps the Today button useful for a range without today. The caller moves the range there. An item row without a `bar` keeps its place and stays empty, as for an item without dates. An owner without a `memberId` means that nobody has the item: the card shows the name without an avatar.

The UI/Timeline stories exercise the parts together. `@aster/timeline` exports `Timeline`, its contract types, `timelineScales` and `needsReview`, while shared civil-day calendar helpers (`calendar.ts`, `CalendarDate`, `Weekday`, `WorkCalendar`) live in `@aster/ui`. See [the grid and timeline contract](grid.md) for the calendar math, interval packing, shared vertical virtualizer, and APG keyboard model.

- `SplitPane` and `SplitPaneMenu` (`packages/ui/src/split-pane/`) implement `leading`, `split`, and `trailing` modes using `--pane-width` (`0..8192` px) with `overflow-x-clip overflow-y-visible` on the split root and pane wrappers. The vertical `BaseSeparator` follows the APG window splitter pattern: stable primary-pane `aria-controls`, primary-pane label, 24 px unobstructed hit target (`w-6 sticky top-0`), lighter resting pill (`bg-border`) that highlights after `delay-intent` on pointer hover-in and immediately on focus, keyboard resize or drag, pointer drag (preview until release, `Escape` cancels), keyboard resize (`ArrowLeft`/`ArrowRight` ±16 px, `Shift` ±64 px, `Home`/`End` bounds), and `Enter` to collapse and restore directly from the clamped controlled `width` while keeping the separator reachable. `SplitPaneMenu` provides the toolbar menu path (`Narrow`, `Widen`, `Collapse`/`Restore`, optional `Reset`).
- `pan-bridge.ts` (`packages/ui/src/pan-bridge.ts`) owns the sole reviewed passive `wheel` listener and `strip.scrollLeft +=` increment capability, forwarding horizontal `deltaX` (normalized for `deltaMode`) and `Shift+wheel` `deltaY` (when `deltaX === 0`) to each pane's sibling horizontal scrollbar strip while ignoring zoom gestures and vertical deltas. `motion.ts` (`packages/ui/src/motion.ts`) owns the narrow `usePrefersReducedMotion(): boolean` `useSyncExternalStore` hook over `window.matchMedia('(prefers-reduced-motion: reduce)')` so programmatic horizontal navigation ("Today" and cluster chooser picks) selects `'smooth'` or `'auto'` while APG keyboard reveal stays instant.
- `TimelineFrame`, `TimelineStripRow`, `TimelineStripGroup`, `TimelineHorizontalStrip`, `TimelineStripSpacer`, and `TimelineStripDivider` own the toolbar, CSS measurement probes, single native `overflow-x-hidden overflow-y-auto` vertical scroll container (with thin themed scrollbars and no outer horizontal scroller), intrinsic-height bottom horizontal scrollbar strips on `bg-card` with a top `border-subtle` only and a `--timeline-strip-min` floor outside the vertical scroller, shared lane `Tooltip` handle, and shared scrollable `BasePopover` bar detail (wrapping `DetailTypeBadge` and exact uncapped count text) and crowded-target cluster chooser card (with lazy detail resolution) inside the `Scope` overlay host.
- `TimelineLaneSidebar` and `TimelineLaneHeaderRow` render sticky lane headers (including one keyboard-operable `TimelineLaneDisclosure` popover button for the active assignee's full name and stats) and normal-flow person rows (`Avatar` / `AgentAvatar`, truncated name and single-line `tabular-nums` `muted-foreground` stats joined by decorative `aria-hidden` `·` separators with shared `Tooltip` hints outside the tab sequence, and pulsing loading skeletons) positioned at `--lane-y` / `--lane-height`.
- `TimelinePane`, `TimelineUpperTick`, `TimelineLowerTick`, `TimelineNonWorkingColumn`, `TimelineGridColumn`, `TimelineRowSurface`, `TimelineRowPart`, `TimelineRowPlaceholder`, `TimelineEmptyPart`, and `TimelineBarPart` own the sticky two-tier header (`--timeline-x` tracks with borderless clipped 1 px partial ticks), non-working shading (preserving 1 px isolated holidays), Today highlight and background vertical rule, single-tab-stop `role="grid"` table (`aria-activedescendant`, `aria-colcount`, `aria-colindex`, `aria-describedby`, narrow `<table>`-only `onFocus` reveal), progressive bar content tiers (reserving title space first, stepping down through `CountBadge`, node, `TypeIcon`, title-only, `empty-bar`, and exact-paint `mark-only` inside a `>= 24 × 24` hit region with a transparent trigger and an outline on focus), `TimelineClusterOverlay` shared crowded-target triggers, opaque AA-contrast dimmed bars, and sharp milestone diamonds with a `border-strong` edge. Hover changes the diamond or mark edge to `foreground`. The trigger stays transparent even when active.
- `useTimelineFocus()` and `useTimelineCard()` keep focus and Popover open/close state in `@aster/ui` (preserving imperative `Enter` item overrides across `details.reason === 'imperative-action'`). Embedded `Grid` mode (`embedded` discriminated prop branch on `GridProps`, `data-timeline-group=""` on embedded group rows, `onFocus` on `GridRoot`'s `<table>`, and `--grid-x` translation on unpinned columns) aligns its sticky header and normal-flow `tbody` with `TimelinePane` while keeping selection and pinned columns stationary. `TypeIcon` includes `task` (`ListTodo` on `bg-type-task`).

#### Dependencies and the critical path

`@aster/timeline` exports `TimelineDependencyKind`, `TimelineEndpoint`, `TimelineDependency` and `TimelineBarLink`. Item timelines accept caller-supplied dependencies. The caller also controls the critical flags on links and bars and includes the dependency count and critical state only in the accessible description. Lane timelines omit the drawing layer.

`@aster/timeline` exports `TimelineLinking`, `TimelineLinkingLabels`, `TimelineLinkChange` and `TimelineLinkCandidate`. Set `scheduling.links` to let users drag from an editable bar or choose Add beside either list in its card. A drag scrolls on both axes. Each editable dependency has a menu to change its kind or remove it. Its radio group checks the current `TimelineBarLink.kind` when available. Selecting it again closes the menu without a request. The picker uses the APG editable combobox with list autocomplete and the grid's cancellable search. Focus stays in the input while arrows move the highlight. Enter selects a current, enabled match. Disabled options expose their reason through `aria-describedby`. The segmented tabs above the single list preserve the query and highlight. The caller supplies proposed lines and dates. A link change with no date changes applies immediately. `@aster/ui` supplies `TimelineLinkLabel` and `TimelineCandidates`.

Item timelines accept `scheduling` and an `editable` flag on each bar. Drag to move or resize, press F2 on an active bar, or choose Edit dates in the detail card. Milestones use the single field of `DateRangePicker`. During a drag, `useEdgeScroll` uses the same edge zone and speed as the grid, with only horizontal scrolling enabled. The caller owns preview and apply. An item without a bar can have `unscheduled`. Its row then shows the place of a first bar below the pointer. A drag draws the bar, a press or F2 asks for both dates, and the change has the ID of the row. Apply it at once, because there is no bar that a preview could move. Use `needsReview` to check whether the preview matches the request. The schedule region announces status and offers Changes, Cancel and Apply. The list shows the old dates struck through above the new dates. A change with a row uses the same navigation as a dependency link. Cancel and Apply focus the pane before the callback runs. Only keyboard actions show the pane outline. The picker keeps the opening action for focus return. Escape in the pane cancels a drag or a proposal before application.

`TimelineLinks` in `@aster/ui` draws the mounted portion of the calendar using `TimelineLink` paths. The background track paints the non-working shading, the row surfaces and the today line. The optional dependency layer sits between them and the bars, shares the calendar translation and ignores pointer events. Hovering a bar or focusing the pane highlights adjacent dependencies. The detail card aligns predecessor and successor text with the list labels. Only buttons have a trailing `muted-foreground` chevron. Their hover fill extends beyond the text. Buttons move focus to the matching bar, requesting an unloaded row first. Press Escape to cancel a pending move.

### Shell

| Component                                                   | Purpose                                                     | Status |
| ----------------------------------------------------------- | ----------------------------------------------------------- | ------ |
| `AppShell`                                                  | [Rail, sidebar, header and content](app-shell.md)           | done   |
| `AppRail`                                                   | App rail with labelled icons and unread badge               | done   |
| `Sidebar`, `SidebarSection`, `SidebarItem`, `SpaceSwitcher` | Space navigation                                            | done   |
| `AccountMenu`                                               | The menu of the signed-in person at the end of the rail     | done   |
| `SpaceIcon`                                                 | The symbol of a space on its tile                           | done   |
| `PlaceList`, `Place`, `PlaceSkeleton`                       | Spaces or projects as links, and their loading state        | done   |
| `NoticeList`, `NoticeGroup`, `Notice`                       | Messages to a person, below the day                         | done   |
| `GroupedLinkList`                                           | Groups of links with a mark, facts, a tag and end text      | done   |
| `MemberList`                                                | Members of a space or project, with role and removal        | done   |
| `PageHeader`                                                | Type icon, title, view tabs and actions                     | done   |
| `DetailDrawer`, `DrawerBody`                                | Floating detail panel with header actions and pinned footer | done   |

### DetailDrawer (`detail-drawer.tsx`)

[Detail drawer](detail-drawer.md) defines the props and keyboard behavior. Use the APG dialog pattern with a modal focus trap only below `lg`. The list supplies its focus ref and keeps its own Escape. When the item changes, focus returns to the drawer and the new body starts at the top. Keep drafts by item in the caller.

Tab reaches the left edge, which follows the APG window splitter pattern. Left widens and Right narrows by 8 px, or 32 px with Shift. Home and End set the minimum and maximum. Escape cancels a drag. Enter returns focus to the drawer instead of collapsing it because closing has its own button and restores the list.

Inside the drawer use `ItemBody` for the body, `ItemHeading` or `ItemTitle` for the title, `ItemPanel` for the content of a tab, `FormColumn` for forms and switches in a wide page (up to 720 px), `ItemSection` for a titled part, `DrawerFooterBar` for the footer and `ItemSkeleton` while the item loads. `DateAnchor` is the box of a date field that a `DateRangePicker` opens from. They live in `packages/ui/src/item-parts.tsx`.

## App shell

Use [the app shell](app-shell.md) for the frame around a page. Pass AppRail and the optional Sidebar as slots. AppShell places its children inside main. Keep the frame mounted across navigation. The caller supplies addresses, current links, section state, desktop width and drawer state.

- AppRail and Sidebar use the APG link pattern. Give the two navigation landmarks distinct names. A plain click or Enter calls onFollow. Supply the full unread label and a CountBadge formatter. Only clipped labels get hints.
- SidebarSection uses the APG disclosure pattern. Omit both open and onOpenChange for a fixed section. A folded section keeps the current SidebarItem. Its menu and link are separate tab stops.
- SpaceSwitcher uses the APG menu button pattern. Pass a MenuRadioGroup with the current space and a MenuItem for all spaces.
- AccountMenu uses the APG menu button pattern. Its trigger is the avatar, named after the person. Pass menu items as children.
- PlaceList is a named list of links. A Place without `to` leads nowhere and is no link. Show PlaceSkeleton while the first answer is on its way.
- NoticeList holds NoticeGroups, each a titled section with a list of Notices. The whole text of a Notice is one link, and the button that marks it as read stands beside it. Without `to` it is no link. Pass `focusRef` for the message that a drawer returns to. See [the inbox](inbox.md).
- `ListTools` holds what stands above such a list and stays while the list changes, in the same column.
- `GroupedLinkList` takes ordered `groups`, each with an `id`, a `title`, an optional localized `count` and `rows`. Each `GroupedLinkRow` with `to` is one native link (APG Link). Without it the row leads nowhere. Enter or a click follows `to`, and modified clicks use its address. Pass the `opened` row ID and `focusRef` for a drawer to return to. A `header` such as `MetricCards` stands above the groups in the same column, and a `footer` such as `LoadMore` follows them.
  - The `mark` and optional `code` precede the `title`. A `finished` row has a muted title. Short facts sit below it and wrap first. A long code takes at most a third of the line. The optional `tag`, `progress` and `end` move below the facts when space runs out. Long values truncate, with their full text in the row's `hint` on hover and keyboard focus.
  - The tag takes a label, hue and an optional variant. End text takes a `quiet`, `strong` or `danger` tone and a `full` label for screen readers that explains the emphasis. The mark and tag must have no actions of their own. See `UI/GroupedLinkList`.
- `MemberList` is a named `ul`/`li` card list of space or project members (`min-h-control-xl` per row), with `Avatar`, wrapping name and optional `note` `Tag`, a quiet borderless role menu button (APG menu button with `MenuRadioGroup` showing each role's optional `description`), and a remove `IconButton` that fades out on hover-capable devices until row hover, row focus, an open role menu, or a pending save. Omit `edit` for read-only rows. Below the `sm` container width (`--container-sm`), the role moves below the name without overflow. `pending` keeps both row controls focusable while blocking edits, `error` renders an inline `role="alert"` below the name, and removing a focused row moves focus to the next row's remove button, then the previous row's, then what `empty` shows in place of the list. When `edit` goes away, the focus moves from a row to the list. Show `PlaceSkeleton` while loading. See `UI/MemberList`.
- SearchDialog is a dialog near the top of the window, and SearchResults an input above groups of links in it. The focus stays in the input while the arrow keys go through the links. Pass the `mainRef` of AppShell as `page` when a link was followed, so that the page has the focus. See [the search](search.md).
- AppShell uses the APG modal dialog pattern below md. Supply an IconButton in PageHeader to open it. Request focus on that button when opening so Escape can return to it.
- The desktop sidebar uses the APG window splitter pattern. Tab reaches its end edge. Left and Right resize it by 8 px, or 32 px with Shift. Home and End set the limits. Enter ends resizing and keeps focus on the edge. The sidebar cannot collapse because its links must stay available.
- PageHeader owns the only h1. For view tabs, wrap the header and its TabPanels in Tabs and pass the TabList to the header. The title shortens first. The tab list scrolls before the actions lose space.

## Batch 1 contracts

### Tag (`tag.tsx`)

```ts
type TagProps = {
  hue: OptionHue
  variant?: 'subtle' | 'solid' // default 'subtle'
  agent?: boolean // show the Bot glyph before the label
  children: string
  truncated?: boolean // default false: when true, wraps the label in Tooltip so full text reveals on hover/focus
  remove?: { label: string; onRemove: () => void }
}
```

- `inline-flex h-control-xs max-w-full items-center gap-1 rounded-xs px-1.5 text-caption`. The label truncates with an ellipsis (`title` is omitted on the native `<span>` because `tooling/deps/capabilities.mjs` restricts native attributes; when `truncated` is true, the label wraps in `Tooltip` so short tags create no tab stop; automatic DOM overflow measurement is blocked in `packages/ui/*` by `tooling/conflicts/host.mjs` `ARCH-DOM` and `tooling/deps/capabilities.mjs` `ARCH-NETWORK`).
- The subtle variant uses `bg-option-<hue>-subtle text-option-<hue>-text`. The solid variant uses `bg-option-<hue> text-option-foreground`. All twenty combinations are static `cva` variants in one compound variant table.
- For a choice or a workflow status, `optionHue(color)` returns the matching hue of the generated palette. When no color is configured, it returns `undefined` so the caller can keep the usual presentation.
- A subtle purple tag on a selected row or card has a thin inset line in its text color to separate the two fills.
- `remove` renders a 24 px Base UI `Button` with a 16 px hover face, the `X` glyph at `xs` and `aria-label={remove.label}`. The label and remove button each reserve at least 24 × 24. A −3 px offset keeps both 2 px outlines inside the 22 px fill. They inherit the verified text color, including `option-foreground` over solid fills.
- Tag values are bounded option labels. The passive hint assumes the whole label fits in the available popup area. Focus stays on the trigger, so a keyboard user cannot scroll a hint that exceeds this bound. Use a details surface for long content.

### Avatar, AgentAvatar, AvatarGroup (`avatar.tsx`)

```ts
type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' // 16, 20, 24, 28 px
type AvatarProps = {
  memberId: string
  name: string
  src?: string
  size?: AvatarSize // default 'sm'
  decorative?: boolean // true when the name is shown next to it
}
type AgentAvatarProps = {
  name: string
  size?: AvatarSize
  decorative?: boolean
}
type AvatarGroupProps = {
  people: readonly {
    memberId: string
    name: string
    src?: string
    agent?: boolean
  }[]
  max?: number // default 3
  size?: AvatarSize
  label: string // accessible name of the group, such as "参与人：张三、李四 等 5 人"
  overflowText: (hidden: number) => string // visible text for the +N chip
  overflowLabel: (hidden: number) => string // accessible text for the +N chip
}
```

- `avatarTint(memberId): AvatarTint` is exported and pure: FNV-1a 32-bit over the UTF-16 code units, then `hash % 6 + 1`. A missing generated tint is an invariant error.
- `avatarInitial(name): string` is exported and pure: the first grapheme from `Intl.Segmenter`, uppercased with `toLocaleUpperCase()` when it is a Latin letter. An empty or whitespace name gives `?`.
- Person avatar: a `rounded-full` circle using Base UI Avatar for image loading. The fallback is the initial on `bg-avatar-<n> text-avatar-<n>-foreground`. Text sizes are `xs` `text-micro`, `sm` and `md` `text-caption`, and `lg` `text-body`, all at weight 500.
- Agent avatar: `rounded-full bg-foreground text-card` with the `Bot` glyph (`xs` glyph for xs and sm, `sm` for md and lg).
- Accessibility: `role="img"` with `aria-label={name}` unless `decorative`, in which case `aria-hidden`.
- Group: avatars overlap by 4 px with a 2 px `card` ring. After `max` it shows a `+N` pill that grows with the localized text in `bg-muted text-muted-foreground`. The group exposes `label` and `overflowLabel(hidden)` as `sr-only` text (because `jsx-a11y/prefer-tag-over-role` rejects `role="group"` on `<div>` and none of its suggested tags are allowed by `capabilities.mjs`), and the individual avatars inside are decorative.

### CountBadge and StatusDot (`badge.tsx`)

```ts
type CountBadgeProps = {
  count: number
  format: (count: number, capped: boolean) => string
  max?: number // default 99, shows "99+"
  tone?: 'destructive' | 'neutral' // default 'neutral'
}
type StatusDotProps = { hue: OptionHue }
```

- CountBadge renders nothing when `count <= 0`. It is `inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-micro tabular-nums`.
  - Destructive: `bg-destructive text-destructive-foreground`.
  - Neutral: `bg-muted text-muted-foreground`.
- `max` must be a positive integer. Invalid caps throw `RangeError`, even for a hidden count. `formatCount(count, format, max = 99)` returns an empty string for non-finite counts or counts below one. It passes the whole count up to the cap and a flag indicating whether it exceeded the cap to the caller's formatter.
- The badge is not announced on its own. The parent puts the count into its accessible name, which is documented in the story.
- StatusDot is a `size-1.5 rounded-full` dot in `bg-option-<hue>`, always `aria-hidden`, and always paired with visible text by the caller. No animation.

### Tabs (`tabs.tsx`)

```ts
<Tabs value onValueChange variant="view" | "section" | "segmented">
  <TabList label={string}>        // accessible name of the tab list
    <Tab value="table">表格</Tab>
    <Tab value="board" count={3} countLabel={t("tabCount", { count: 3 })} formatCount={formatCount}>看板</Tab>
  </TabList>
  <TabPanel value="table" focusable?={boolean}>…</TabPanel>
</Tabs>
```

- Wraps Base UI Tabs. The variant is read from context by `TabList` and `Tab`. Arrow-key navigation, activation and ids come from Base UI.
- In a narrow place the section tabs scroll sideways above their line, so the page never gets wider.
- View variant (page header):
  - list: `flex gap-1`;
  - tab: `h-control-sm rounded-sm px-3 text-body text-muted-foreground hover:bg-accent`;
  - selected: `bg-muted text-foreground font-medium` with `muted-hover` on hover.
- Section variant (drawer):
  - list: `flex gap-6 border-b border-border`;
  - tab: `relative h-control-lg min-w-6 justify-center text-body text-muted-foreground hover:text-foreground`;
  - selected: `text-foreground font-medium`, with a 2 px `selected-foreground` underline drawn by an `after:` pseudo-element.
- Segmented variant (mode switcher):
  - list: `relative inline-flex items-center rounded-sm bg-muted p-0.5`;
  - indicator: `BaseTabs.Indicator` positioned via Base UI's `--active-tab-left`, `--active-tab-top`, `--active-tab-width` and `--active-tab-height` CSS variables (`rounded-xs bg-card shadow-raised`, sliding with `motion-safe:transition-[translate,width] motion-safe:duration-base motion-safe:ease-enter`, jumping under reduced motion);
  - tab: `relative h-6 min-w-6 justify-center rounded-xs px-2.5 text-caption text-muted-foreground hover:text-foreground data-active:font-medium data-active:text-foreground`.
- `TabPanel` defaults to `focusable = true` (`tabIndex={0}` when active per APG Tabs). Set `focusable={false}` (`tabIndex={-1}`) when the panel wraps an interactive composite widget that already provides the next focusable stop.
- An optional `count` requires `formatCount` and `countLabel`, a translated phrase with the full count. Use the catalog plural forms for both `tabCount` and `avatarOverflow`, with the numeric `count`. A neutral `CountBadge` shows the capped number. The hidden phrase augments the accessible tab name only when the chip is shown. `Tabs` accepts nullable `value`, a string `defaultValue`, `onValueChange(value: string | null)` (null when the last enabled tab is removed or disabled in uncontrolled mode) and `variant?: 'view' | 'section' | 'segmented'` (default `'view'`). `Tab` accepts `disabled?: boolean` and `children: ReactNode`.
- Active tabs are styled with Base UI 1.9.0's `data-active` attribute (and disabled tabs with `data-disabled`).

### ViewBar and QuickFilterChips (`view-bar.tsx`, `filter-chips.tsx`)

`ViewBar` uses APG Tabs with manual activation. Place it below the page header. Supply ordered `items` with an `id`, a `name` and optional `personal` and `stale` flags. Pass the selected ID as `value` and handle `onValueChange(id)`. The children fill the active panel. A list with its own toolbar or grid provides the panel's first focus target.

- Give `labels` the tab list's `label`, `more`, `create`, `personal`, `stale` and the `search` labels of `SearchList`. A person glyph marks a private view and a warning triangle marks a stale one. Both descriptions and the full name remain in the tab's accessible name and native hint.
- The bar measures the tabs, gaps and More button in the current scope. The first tab and the selection keep their places. Other tabs move into More from the end, in their original order. Long names shorten before the controls move. Pass the selected view's menu in `actions` and `onCreate` for the plus button.
- Left and Right move focus. Home and End move to the first and last visible tab. Enter or Space selects it. More is a separate button opening a searchable APG combobox. Escape returns to More. Choosing an option reveals and focuses its tab. Pass a new `focusRequest` object to restore that focus after navigation.

`ListFilterChips` shows the same buttons above a `GroupedLinkList`, in the column of its rows, and wraps them. `QuickFilterChips` is a named group of APG toggle buttons. Pass `label`, `items` with IDs and names, `selected` IDs and `onToggle(id)`. Each press changes only one filter. Space and Enter work on each button. The strip scrolls horizontally within a third of the toolbar. Clipped names have a full hint on hover and focus.

The `UI/ViewBar` stories cover many views, long names in both themes, choosing a hidden view by keyboard and toggling a filter. The component interaction test resizes the same row and checks selection and focus after overflow.

### Checkbox (`checkbox.tsx`)

```ts
type CheckboxProps = (
  | { label: string; labelHidden?: false } // visible label next to the box
  | { label: string; labelHidden: true } // label used as aria-label only
) & {
  checked?: boolean | 'indeterminate'
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
}
```

- Wraps Base UI Checkbox (`Checkbox.Root` and `Checkbox.Indicator`), mapping `checked === 'indeterminate'` to Base UI's `indeterminate` prop and styling via `data-checked`, `data-indeterminate` and `data-disabled`. The input border contrasts with background, card, popover, sunken, hovered rows and selected rows. The root is 24 × 24 with a `size-4 rounded-xs border border-input bg-card` inner box.
  - Checked and indeterminate: `bg-primary border-primary text-primary-foreground`, one solid shape without a gray edge. The `Check` or `Minus` glyph is `xs` with stroke 3, because a thin glyph fades on a fill.
  - Pointer over an empty box: `border-primary bg-selected`.
  - Focus-visible: `ring`.
  - Disabled: reduced opacity and `cursor-not-allowed`.
- The clickable area is at least 24 × 24, even when the label is hidden.
- Add `Minus` to the curated icon set and the icon gallery.

### MetricCard (`metric-card.tsx`)

```ts
type MetricCardProps = {
  label: string
  value: number
  format: (value: number) => string // caller formats the value in the active locale
  detail?: string // the same in another unit, below the value
  tone?: 'default' | 'risk'
  onSelect?: () => void // when set, the card is a button that filters the view
}
```

- `rounded-md border border-border bg-card px-4 py-3`.
- The label is `text-caption text-muted-foreground`. The value is `text-display tabular-nums text-foreground`, or `text-destructive-text` for `risk`.
- With `onSelect`, the whole card is a Base UI Button with `hover:bg-accent` and a focus-visible ring. Without it, the card is a plain element.

`MetricCards` shows two cards in a row, and all in one row from the `field-list` width of its own container. It takes a `label` and the `cards` with an `id` each.

### TrendChart (`trend-chart.tsx`)

```ts
type TrendChartProps = {
  label: string // says in one sentence what the chart shows
  points: { id: string; label: string; hint: string }[] // one for each day
  lines: TrendLine[] // `strong` or `quiet`, one value for each point
  guide?: TrendGuide // from a count at the first point to nothing at a later one
  format: (value: number) => string
}
```

- `trend-scale.ts` computes everything that is drawn. It has no React and its own unit tests. The axis starts at zero and has whole numbers.
- `undefined` means that nobody knows the value, or that it is still to come. The line has a gap there and is never joined over it.
- One line is `strong`: `primary`, with a light area below it and a dot at its end. The others are `quiet`. Both keep apart from `card` in light and dark. The guide is a thin dashed line.
- The pointer over a day shows a line and the `hint` of that day. Assistive technology and the keyboard get a `PlainTable` with the same numbers, which the caller offers beside the chart.
- The legend names every line. Text keeps the colors of text.

### AmountChart (`amount-chart.tsx`)

```ts
type AmountChartProps = {
  label: string // says in one sentence what the chart shows
  points: { id; label; hint; value: number; limit: number }[] // one for each day
  names: { value: string; over: string; limit: string } // for the legend
  format: (value: number) => string
}
```

- `ChartFrame` holds the axis, the days, the hints and the legend of this chart and of `TrendChart`. It is private to the package. `chart-shapes.ts` has what both draw, and `amount-scale.ts` the bars.
- A bar is at most 24 px wide, with round corners at its end. What is above `limit` is `destructive`, two pixels apart. A short line marks the limit, also on a day without a bar. A `limit` of zero means that nothing fits.
- Up to seven days have their names below them. More days name only the first and the last.
- Offer a `PlainTable` with the same numbers beside it.

## Batch 2 contracts

Batch 2 covers the action and overlay primitives that every screen needs:

- `Button` and `IconButton`
- `Tooltip`, `Popover` and `Menu`
- `Separator`, `Skeleton` and `Spinner`

Every floating part follows the same five rules:

- It portals into the current `Scope` host, the same one `Dialog` uses. It never portals into `body`.
- It is positioned by Base UI's Positioner. Never set position styles by hand.
- **Enter and exit.**
  - Enter uses `duration-base ease-enter`: opacity from 0, and scale from 0.98 at the side origin Base UI provides.
  - Exit uses `duration-fast ease-exit`.
  - Use Base UI's `data-starting-style` and `data-ending-style`.
  - Under `prefers-reduced-motion`, use only a `duration-fast` opacity fade.
- Menu, Popover and Tooltip cap width and height using the Base UI Positioner’s `--available-width` and `--available-height`. They wrap unbroken strings and scroll when necessary.
- It uses `z-popover`. Dialogs keep `z-dialog`. A popup that opens inside a dialog belongs to the layer of that dialog and stands above it. The popup and backdrop enter with `duration-slow ease-enter` and exit with `duration-fast ease-exit`. Only the popup scales. Reduced motion uses a fast opacity transition on both.
- `Escape` closes it, and focus returns to the trigger. Both come from Base UI.

### Button (`controls.tsx`, extends the existing component)

```ts
type ButtonProps = {
  children: string
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive' // default 'secondary'
  size?: 'sm' | 'md' | 'lg' // h-control-sm / md / lg, default 'md'
  icon?: IconName // leading glyph from @aster/ui/icons
  trailingIcon?: IconName // e.g. ChevronDown for menu triggers
  type?: 'button' | 'submit' // default 'button'
  disabled?: boolean
  onClick?: () => void
  testId?: string
}
```

`IconName` is the union of the curated glyph names, exported from `@aster/ui/icons`. A component resolves the glyph. Callers never pass elements.

**Variants**

| Variant     | Classes                                                                 | Use                                                                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| primary     | `bg-primary text-primary-foreground hover:bg-primary-hover`             | One per header or section                                                                                                                                                                     |
| secondary   | `bg-secondary text-secondary-foreground hover:bg-secondary-hover`       | —                                                                                                                                                                                             |
| outline     | `border border-border bg-card text-foreground hover:bg-accent`          | The common toolbar and header action, such as 分享                                                                                                                                            |
| ghost       | `text-foreground hover:bg-accent`                                       | Toolbar text buttons, such as 筛选 and 排序                                                                                                                                                   |
| destructive | `bg-destructive text-destructive-foreground hover:bg-destructive-hover` | Add the semantic role `destructive-hover`, which points to a new primitive `red.10` = `#ab2328` in both themes. Add the contrast pair `destructive-foreground` on `destructive-hover` at 4.5. |

**Sizes**

| Size | Padding  | Gap       | Text           | Icon |
| ---- | -------- | --------- | -------------- | ---- |
| sm   | `px-2.5` | `gap-1`   | `text-body`    | `sm` |
| md   | `px-3.5` | `gap-1.5` | `text-body`    | `md` |
| lg   | `px-4`   | `gap-1.5` | `text-body-lg` | `md` |

Every button uses `rounded-sm` and `font-medium`. It is never fully round.

**Migration.** The existing callers pass no variant and rely on `primary`. Migrate them to an explicit `variant="primary"` in the same change, because the default becomes `secondary`.

### IconButton (`icon-button.tsx`)

```ts
type IconButtonProps = {
  icon: IconName
  label: string // required: aria-label and tooltip text
  variant?: 'ghost' | 'outline' // default 'ghost'
  size?: 'xs' | 'sm' | 'md' // square h-control-xs / sm / md, default 'sm'
  pressed?: boolean // toggle buttons, such as 关注; sets aria-pressed and selected styling
  disabled?: boolean
  onClick?: () => void
  tooltip?: boolean // default true: show `label` in a Tooltip on hover and focus
}
```

- Square, `rounded-sm`.
- Icon sizes: `xs` for size `xs`, `sm` for size `sm`, `md` for size `md`.
- `pressed` adds a persistent 2 px inset border in `selected-foreground` over `selected` and `selected-hover`, separate from the keyboard outline. All icon buttons, including Menu and Popover triggers, reserve a 24 × 24 minimum around the 22 px XS face.

### Tooltip (`tooltip.tsx`)

```ts
<Tooltip content={t('tooltipTopTip')} side="top">
  {t('tooltipTop')}
</Tooltip>
<Tooltip icon="CircleHelp" label={t('tooltipHelp')} content={t('tooltipTopTip')} />
```

- **Trigger mechanism.** Because `tooling/check-ui-policy/classes.mjs` rejects JSX prop `render` (`UI-STYLE`) and unchecked prop spreads (`UI-SPREAD`), `Tooltip` renders Base UI's `<Tooltip.Trigger type="button">` directly around non-interactive `children`, and `IconButton` integrates `Tooltip.Root` + `Tooltip.Trigger` directly so no nested `<button>` is created.
- **Trigger name.** Supply either visible string children that name the button or a curated `icon` with a required translated `label`. Arbitrary JSX children and overriding a visible name are excluded by the props. Additional help uses `aria-describedby` pointing to a stable hidden description available before focus. Hints repeating a string name, including IconButton and Tag overflow hints, stay unlinked.
- **New tokens.** Add the semantic roles `tooltip` and `tooltip-foreground`, with contrast pairs at 4.5 in both themes:
  - Light: `gray.12` with `white`.
  - Dark: `gray.8` with `gray.12`.

  Tooltips read as passive labels, so they are inverted from the panels. Also:
  - Document the roles in design-system §2 under Surfaces.
  - Regenerate the token outputs.
  - Add the roles to the colors gallery.

- **Surface:** `rounded-xs px-2 py-1 text-caption`, with no shadow in light. In dark, add a 1 px `border` ring (`ring ring-border`, keyed on `Scope` theme).
- **Timing:** 400 ms open delay and 0 ms close via `<Tooltip.Provider delay={400} closeDelay={0}>` inside `Scope`. Moving between adjacent tooltips opens the next one instantly. `data-instant` disables transitions.
- **Truncation:** `Tag` accepts `truncated?: boolean` (default `false`) and wraps its label in `Tooltip` only when `truncated` is `true`, so short labels create no tab stop. Automatic DOM measurement (`scrollWidth > clientWidth` / `ResizeObserver`) is currently blocked in `packages/ui/*` by `tooling/conflicts/host.mjs` (`ARCH-DOM`) and `tooling/deps/capabilities.mjs` (`ARCH-NETWORK`).

### Popover (`popover.tsx`)

```ts
<Popover trigger={OverlayTrigger} title={string} titleHidden?={boolean} size?={"popover" | "panel" | "order"} side? align? open? defaultOpen? onOpenChange?>
  {content}
</Popover>
```

- **Trigger:** accepts `OverlayTrigger` (`string`, button descriptor `{ label, variant?, size?, icon?, trailingIcon?, disabled? }`, or icon-only descriptor `{ icon, label, iconOnly: true, variant?, size?, disabled? }`), rendered directly on Base UI's `Popover.Trigger` (avoiding the banned `render` prop).
- **Surface:** `bg-popover text-popover-foreground shadow-overlay rounded-md p-3 w-70` (280 px from the 4 px spacing scale). The panel size is 600 px wide (400 px for ordering) and keeps the header and footer outside the scrolling list.
- **Title:** use Base UI's Title part. When `titleHidden` is set, the title is visually hidden (`sr-only`) but still names the popup.

### Menu (`menu.tsx`)

Pass `triggerRef` to restore focus to the button after a menu action opens a dialog.

```ts
<Menu trigger={OverlayTrigger} label={string} side? align? open? defaultOpen? onOpenChange?>
  <MenuGroup label?={string}>
    <MenuItem icon? shortcut?={string} tone?="default" | "destructive" disabled? onSelect>文本</MenuItem>
    <MenuRadioGroup label value>
      <MenuRadioItem value description?={string} onSelect disabled?>Kind</MenuRadioItem>
    </MenuRadioGroup>
    <MenuCheckboxItem checked onCheckedChange disabled?>文本</MenuCheckboxItem>
  </MenuGroup>
  <MenuSeparator />
</Menu>
```

- **Trigger:** accepts `OverlayTrigger`, rendered directly on Base UI's `Menu.Trigger` (avoiding the banned `render` prop).
- **Surface:** the same surface as Popover, with `p-1` and `w-45` (180 px preferred width, capped to available space).
- **Items:**
  - `min-h-control-md rounded-xs px-2 gap-2 text-body`. Action and checkbox labels wrap so the distinguishing end of a label remains visible.
  - Highlighted (`data-highlighted`): `bg-accent`.
  - Destructive: `text-destructive-text`.
  - `MenuRadioGroup` takes a label and the current value. Each `MenuRadioItem` has a distinct value and the same check mark as a checkbox item. Pass optional `description` for secondary caption text linked via `aria-describedby`, keeping the label as the accessible name. Selecting an item calls its `onSelect` and closes the menu.
  - `MenuCheckboxItem` is controlled only. Its check mark uses `popover-foreground` against `popover` and highlighted `accent`. The caller owns `checked` across menu unmounts and updates it through `onCheckedChange`.
  - Checked items show `Check` at `sm` in a leading 16 px (`size-4`) slot.
  - Shortcut text is `text-caption text-muted-foreground` and end-aligned. It wraps within `max-w-12`.
  - Group labels are `text-caption text-muted-foreground`, with `px-2` and a minimum height of 28 px (`min-h-control-sm`).
- **Keyboard:** typeahead, arrows and `Escape` come from Base UI.

### Toaster and useToast (`toast.tsx`)

```ts
type ToastMessage = {
  readonly id?: string // the subject: a second toast with this id replaces the first
  readonly tone?: 'success' | 'warning' | 'destructive'
  readonly title: string
  readonly detail?: string
  readonly action?: { readonly label: string; readonly onSelect: () => void }
}
function Toaster(props: {
  labels: { region: string; close: string }
  children: ReactNode
}): ReactNode
function useToast(): {
  show: (message: ToastMessage) => string
  close: (id: string) => void
}
```

- `Toaster` stands once, inside the `Scope` of the app. `useToast` throws `UI_TOASTER_REQUIRED` outside of it. Both functions keep their identity.
- [The design system](design-system.md#toasts) says when to use a toast and how long it stays. The caller sets neither time nor place.
- The action closes the toast and then calls `onSelect`, once, also when a person presses twice.
- A replaced toast keeps its place, starts its time again and is announced again.
- A `destructive` toast is announced at once, the others politely. Showing a toast leaves focus where it is.
- Each toast follows the APG non-modal dialog pattern. Base UI uses `F6` to focus the region. From there, `Shift+Tab` returns to the previous control and `Tab` enters the newest toast. `Escape` closes the focused toast and moves focus to another toast or back to the previous control.
- A swipe to the left closes a toast.

### Separator, Skeleton, Spinner

- **`Separator`** (Base UI Separator): orientation `horizontal` or `vertical`. It is a 1 px `bg-border` line, decorative by default (`aria-hidden="true"`), with an optional `label` that makes it semantic (`role="separator"` + `aria-label`).
- **`Skeleton`:** `shape: 'text' | 'circle' | 'block'`, plus `size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'` (default `'md'`: `circle` uses the avatar scale `16 / 20 / 24 / 28` plus `size-control-xl`; `block` uses `h-control-xs`..`xl`; `text` uses `16 / 20 / 24 / 28 / 32`). It is `bg-muted`, pulses opacity with `motion-safe:animate-pulse` (`aster-pulse`, staying static under reduced motion), is `aria-hidden`, and the surrounding region carries `aria-busy`.
- **`Spinner`:** `size?: 'sm' | 'md'` (14 and 16 px, default `'md'`), a `label` that is required, rendered on `<output aria-label={label}>` (implicit `role="status"`, satisfying `jsx-a11y/prefer-tag-over-role` and `capabilities.mjs`) with an `sr-only` label span.
  - The arc is drawn in `currentColor` using CSS borders (`border-2 border-current/25 border-t-current`, since `capabilities.mjs` restricts raw SVG attributes to `Brand`).
  - It rotates with a motion token `--animate-spin` (`animate-spin`), added to the token outputs as `aster-spin 800ms linear infinite`.
  - Under reduced motion (`motion-reduce:animate-none`) it stays still, and the label still announces.

### Stories and tests

- Every family gets a story file showing every variant and size, in both themes and both locales.
- **Play tests:**
  - Tooltip appears on focus and hides on `Escape`.
  - Popover and Menu: open, move with the keyboard, select, close, and focus returns to the trigger.
  - Checkbox items in Menu toggle.
  - `IconButton pressed` toggles `aria-pressed`.
- Unit-test any pure helper.
- Do not register visual baselines in this batch.

## Batch 3 contracts

Batch 3 contains the form parts and two containers that every workbench and drawer needs:

- `Textarea`, `Select` and `SearchSelect`
- `Field` and `FieldList`
- `Block` and `EmptyState`

Input accepts `labelHidden`, `disabled` and `size` (sm, md or lg, default lg). Use md and a hidden label for inline editors. `onEnter` takes the place of sending the form, such as going on to the next line of a list. It does not run while an input method is composing.

`@aster/ui` shares two checks for text fields. `bytes(text)` counts UTF-8 bytes. `isWebAddress(text)` checks the basic shape of an HTTP or HTTPS link. The server decides whether to accept it.

### Textarea (`textarea.tsx`)

```ts
type TextareaProps = {
  fit?: 'limited' | 'content'
  readOnly?: boolean
  label: string
  labelHidden?: boolean
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  error?: string
  disabled?: boolean
  focusRequest?: object // a new object moves the focus here
}
```

- Set `readOnly` to keep the text focusable and selectable while a request runs.
- The surface, label, focus, invalid and disabled states match `Input`. The text is `text-body-lg` with `px-3 py-2`.
- With the default `fit="limited"`, it grows from 3 to 12 lines and then scrolls. The limits are `textarea-min` and `textarea-max`. With `fit="content"`, it grows from one line without a limit. A hidden copy of the text sets the height in CSS.
- The page does not jump while the field grows or shrinks. The caret stays visible.

### Select (`select.tsx`)

APG select-only combobox. For short lists that need no search, such as an operator or a page size. It wraps Base UI Select.

```ts
type SelectOption = {
  readonly value: string
  readonly label: string
  readonly hue?: OptionHue | undefined
  readonly disabled?: boolean | undefined
}
type SelectProps = {
  focusRequest?: object | undefined
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  label: string
  labelHidden?: boolean
  options: readonly SelectOption[]
  value: string
  onValueChange: (value: string) => void
  size?: 'sm' | 'md' // default 'md'
  disabled?: boolean
  error?: string
}
```

- A new `focusRequest` object focuses either select trigger. Set `restoreFocus={false}` on `SearchSelect` to move focus elsewhere after a choice. Use `onDismiss` on a new field to discard the row when the list closes without a choice.
- Both selects start open when `defaultOpen` is true. `onOpenChange` reports opening and closing.
- A choice with a `hue` shows its label on a colored Tag in the list and on the trigger. Type-ahead, the accessible name and the check mark work the same for every choice.
- **Trigger:** the border and surface of `Input`, the label of the chosen option, and a `ChevronDown` at `sm`. It is as wide as its container. A long label is cut with an ellipsis.
- **Popup:** the surface and motion of `Menu`, below the trigger and at least as wide. A check at the end of the row marks the chosen option. Opening it scrolls to that option.
- Typing a letter, arrows, `Home`, `End` and `Escape` come from Base UI. Closing returns the focus to the trigger.

### SearchList (`search-select.tsx`)

Use this APG editable combobox as the only content of a filter or order popover. Pass `label`, `labels` and `items` as for `SearchSelect`. It focuses the search input on mount. A choice calls `onValueChange(choice)`. Escape belongs to the popover.

### SearchSelect (`search-select.tsx`)

APG editable combobox with list autocomplete. For fields, options and people. It wraps Base UI Combobox with the input inside the popup.

For a time zone picker, pass `timeZones(current)` as the items and `timeZone(current)` as the value. The choices include UTC and the browser’s time zones with their current offsets. The stored zone stays selectable even when this browser does not know its offset.

```ts
type Choice =
  | {
      readonly kind: 'option'
      readonly id: string
      readonly label: string
      readonly hue?: OptionHue | undefined // shown as a Tag
      readonly variant?: 'subtle' | 'solid' | undefined
      readonly icon?: IconName | undefined // shown before plain text
      readonly disabled?: boolean | undefined
    }
  | {
      readonly kind: 'person'
      readonly id: string
      readonly label: string
      readonly agent?: boolean | undefined
      readonly src?: string | undefined
    }

type SearchSelectProps = {
  focusRequest?: object | undefined
  restoreFocus?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  label: string
  labelHidden?: boolean
  placeholder: string
  size?: 'sm' | 'md'
  disabled?: boolean
  error?: string
  items: readonly Choice[]
  labels: {
    search: string // names the input and is its placeholder
    empty: string
    searching: string
    failed: string
    clear: string
    overflowText: (hidden: number) => string
    overflowLabel: (hidden: number) => string
  }
  search?: {
    // The server searches. Without it, the popup filters `items` by label.
    readonly query: string
    readonly onQueryChange: (query: string) => void
    readonly phase: 'searching' | 'failed' | 'ready'
  }
} & (
  | {
      multiple?: false
      onDismiss?: (() => void) | undefined
      value: Choice | null
      onValueChange: (value: Choice | null) => void
    }
  | {
      multiple: true
      value: readonly Choice[]
      onValueChange: (value: readonly Choice[]) => void
    }
) & { allowClear?: boolean }
```

- **Trigger:** the same box as `Select`. One value shows as its tag, as an avatar with the name, or as text. Several values stay on one line. Leave 4 px between tags, 4 px between avatar and name and 12 px between people. The combobox announces its label, expanded state and all selected names, including hidden values, or the placeholder when empty. Those that do not fit become `+N`, settled before the first paint, using the grid fit calculation with measured choices and localized counts. Grid cells keep their fixed estimates.
- **Popup:** a `control-md` search row has a muted `sm` Search icon, a borderless input aligned with the list labels and space for a spinner at the end. A full-width `border-subtle` line separates the row from the list. The caret and the highlighted row show where the focus is, so the popup needs no ring. A footer shows Clear when `allowClear` is set. The popup is at least 240 px wide and never narrower than the trigger.
- **One list.** The rows are the same parts that the grid's picker uses. Move them out of `grid-picker.tsx` so that both import them. Nothing is copied.
- **The rules of the grid's picker hold here too.**
  - Nothing in the open popup moves while the person works. Progress is a spinner at the end of the search row, and earlier matches stay until new ones arrive.
  - Pass the matches from `useChoiceSearch` as `items` so they stay during a query change and clear when the search function changes.
  - `Enter` takes the highlighted match or the first one, and never one from an earlier search.
  - A disabled choice that was picked earlier can still be removed.
  - Keys that belong to an input method never pick or close anything.
- **Single** closes after a pick. **Multiple** stays open. Chosen items are listed first when the popup opens and do not move while it is open. `Backspace` in an empty search removes the last one.
- `Escape` closes the popup and returns the focus to the trigger.

### Field and FieldList (`field.tsx`)

```ts
type FieldListProps = { columns?: 1 | 2; children: ReactNode }
type FieldProps = {
  label: string
  required?: string // accessible text of the asterisk, such as "Required"
  emptyText: string // "To fill in"
  status?:
    | { readonly kind: 'saving'; readonly label: string }
    | { readonly kind: 'error'; readonly text: string }
  edit?: {
    readonly label: string // "Edit priority"
    readonly editing: boolean
    readonly onEditingChange: (editing: boolean) => void
    readonly editor: ReactNode
    readonly via?: 'value' | 'button' // default 'value'
  }
  target?: RefObject<HTMLElement | null> // gets the focus when `edit` goes away
} & (
  | { multiline: true; children: string }
  | { multiline?: never; children?: ReactNode }
)
```

- **Semantics.** `FieldList` is a description list: each label is a `dt` and each value a `dd`.
- **Label column:** 96 px, from the component token `field-label`. A long label wraps. Labels are `muted-foreground`, and the asterisk is `destructive-text`.
- **Row:** at least `control-md` high. Use an md control with a hidden label. Show `emptyText` for missing values. Hover or focus reveals clipped single-line text in the grid tooltip. A read-only value keeps focus when it fits again and leaves the tab order. A `multiline` field shows the whole string from one line up. Use `Textarea` with `fit="content"` so editing keeps the same height, even with a wrapper.
- **`via: 'value'`:** the whole value is a button named by `edit.label` followed by the visible value for voice control, with the `accent` fill on hover. The value must not contain a link or a button.
- **`via: 'button'`:** for values with links. A pencil `IconButton` sits at the end of the row. It shows on hover, on focus inside the row, and always on devices without hover.
- **Editing.** When it starts, the focus goes into the editor. `Escape` calls `onEditingChange(false)` unless a popup or an input method used the key. When editing ends, by `Escape` or by the caller, the focus returns to the button, but only if it was still inside the field. Saving belongs to the caller. In Details, option, person and date editors open immediately. Closing the popup ends the edit. One Escape returns focus to the value. In a field, choosing a valid end date also commits the range.
- **Status.** Saving shows a spinner at the end of the row. An error is shown under the value at the same text inset, describes it, and is announced.
- **Two columns** apply when the list is at least 560 px wide. This is a container query with the named size `field-list`.

### Block (`block.tsx`)

```ts
type BlockProps = {
  title: string
  level?: 2 | 3 // heading level, default 2
  type?: WorkItemType // TypeIcon before the title
  count?: {
    readonly value: number
    readonly label: string
    readonly format: CountBadgeProps['format']
  }
  actions?: ReactNode
  padding?: 'none' | 'md' // 'none' for tables
  children: ReactNode
}
```

- A `section` named by its heading, on `card` with a border and `rounded-md`. Content with `padding: 'none'` is clipped to the rounded corners, but focus outlines inside stay visible.
- The default `md` body padding is 16 px on both sides and below the content. The header provides the space above it.
- The header is 44 px high, with the title in `text-title-sm`. A long title is cut before the actions are.

### EmptyState (`empty-state.tsx`)

```ts
type EmptyStateProps = {
  icon: IconName
  title: string
  level?: 2 | 3 // default 3
  description?: string
  alert?: boolean // the title and the description are announced
  action?: {
    readonly label: string
    readonly icon?: IconName
    readonly onClick: () => void
    readonly focusRequest?: object // each new object brings the focus here
  }
}
```

- A centered stack with the icon in a 40 px `muted` circle, the title in `text-title-sm`, and a description of at most 320 px in `muted-foreground`. The action is a `secondary` button.
- It centers itself in the space its container gives it and needs no fixed height.

### Stories and tests

Each component has a story file with every variant, both themes and both locales, and a play test for each behavior named above. Visual baselines cover:

- the form parts in all states on one sheet;
- `Select` and `SearchSelect` open, the latter with options, with people and while searching;
- `FieldList` with one and two columns, with one field in edit, one saving and one failed;
- `Block` around a list, and `EmptyState` inside a block.

Browser flows in three engines:

- a text area grows, stops at 12 lines in limited mode and shrinks again, and the page does not scroll;
- `SearchSelect` with an input method, with a late search answer, and with the keyboard only. Check the trigger with one, many and no values;
- a field is edited by mouse and by keyboard, and the focus comes back. Check the clipped value on hover and focus;
- opening and closing a field's editor moves no other element, including with one and twenty lines. The value and error start at the same edge.

## Batch 4 contracts

Settings, forms and the detail drawer need three small parts.

### Switch (`switch.tsx`)

```ts
type SwitchProps = {
  readonly label: string
  readonly labelHidden?: boolean
  readonly description?: string
  readonly checked: boolean
  readonly onCheckedChange: (checked: boolean) => void
  readonly pending?: string // such as "Saving", while the change is sent
  readonly unavailable?: string // why this person cannot change it
}
```

- **Use.** APG switch. A switch applies at once. In a form with a save button, use `Checkbox`. The label names the setting and never changes with the state: "Notify owners", not "Notifications on".
- **Place.** The text stands at the start and takes the space, the switch stands at the end, level with the first line of the label. The description is `text-caption` in `muted-foreground`. A press anywhere on the row toggles. With `labelHidden` there is only the switch, with a target of at least 24 × 24.
- **Look.** A 28 × 16 px track has an `input` border and a 12 px thumb. Off uses `input` with a `card` thumb. On uses `primary` with a `primary-foreground` thumb. The thumb position shows the state without color.
- **Motion.** The thumb slides and the track changes its color over `duration-base`. Reduced motion keeps only the color. Nothing moves on the first paint.
- **Pending.** The switch shows the `checked` value that the caller passes, and a spinner inside the thumb. It is `aria-busy`, ignores presses, and keeps its focus, width and color.
- **Unavailable.** The same form as an unavailable action of `NodeCard`: `aria-disabled`, still reachable with `Tab`, and the reason is its description and its hint. Hovering the row or focusing it by keyboard opens the hint at the track. Only the track fades to 60% opacity. An available switch uses only a pointer cursor on hover.

### RadioGroup (`radio-group.tsx`)

```ts
type RadioGroupProps<V extends string> = {
  readonly label: string
  readonly labelHidden?: boolean
  readonly value: V | undefined
  readonly onValueChange: (value: V) => void
  readonly options: readonly {
    readonly value: V
    readonly label: string
    readonly description?: string
    readonly icon?: ReactNode
    readonly unavailable?: string
  }[]
  readonly layout?: 'list' | 'cards' // default 'list'
  readonly error?: string
  readonly disabled?: boolean
}
```

- **Use.** APG radio group. Two to five choices that a person compares before choosing. For more choices, or where space is short, use `Select`.
- **`list`:** one choice per row with 8 px between the rows. The radio is level with the first line of its label. The selected radio uses `primary` for both fill and border.
- **`cards`:** for choices with a description, such as who can see a project. Equal columns when every card gets at least 200 px, otherwise one below the other. A card is `rounded-md` with a `border` on `card` and 12 px of padding. The icon stands before the label, the radio at the end of the first line. The chosen card has the `selected` fill and a `selected-foreground` border. All cards in a row have the same height.
- **Radio:** a circle of 16 px with an `input` border on `card`. Chosen: `primary` with a dot of 6 px in `primary-foreground`. On a selected card the circle uses a `selected-foreground` border to keep its contrast. The dot fades in and scales from 0.85 over `duration-fast`. Reduced motion keeps only the fade.
- The whole row or card is the target, at least 24 px high. Available list items use only a pointer cursor on hover. An available, unselected card changes its border to `border-strong` on hover over `duration-fast`. The selected card keeps its border.
- **Keys:** the radio group of Base UI. One tab stop, the arrows move and choose, and skip a choice that is not available.
- **Unavailable:** the reason takes the place of the description and is always visible, because neither a hint nor the focus reaches such a choice. Disabled and unavailable options fade only the circle and icon to 60% opacity. All text keeps its full contrast.
- **Label and error** look and behave like those of `Input`. The group carries the name, the error and `aria-invalid`.

### Breadcrumb (`breadcrumb.tsx`)

```ts
type BreadcrumbProps = {
  readonly label: string // "Location"
  readonly more: string // names the menu of the hidden items
  readonly items: readonly {
    readonly id: string
    readonly text: string
    readonly onSelect?: () => void
  }[]
}
```

- APG breadcrumb. Use buttons for actions because the caller supplies callbacks instead of URLs. A `nav` with an ordered list, at `text-body` in a row of `control-sm`. An item with `onSelect` is a button in `muted-foreground` that gets the `accent` fill on hover. The last item is the current place: `foreground`, weight 500, `aria-current="page"`, never a button. The separators are `/` in `faint-foreground`, hidden from assistive technology. Measure 12 px on each side of every separator, including beside the menu and the current item. The first label or menu glyph starts at the edge. Its button extends past the edge.
- **When the space is short,** the items between the first and the last move into a menu behind "…", nearest to the first one first. The menu lists them in the order of the path. Then the first item moves into the menu too. Only when the last item stands alone beside "…" and still does not fit is it cut, and its hint gives the whole text. Only a clipped title takes Tab focus for its hint, and it keeps focus when it fits again. Static ancestors stay readable as disabled menu items.
- It measures with `useMeasuredList` or the helpers below it. Nothing flickers on the first paint, and the focus stays on "…" while its width changes.

### Stories and tests

- **Stories** `UI/Switch`, `UI/Radio group`, `UI/Breadcrumb` with every variant. **`UI/Switch` → `Settings`** shows them together as the settings of a project: a `Block` "Access" with radio cards (private, space, organization), where one is not available, and a `Block` "Notifications" with four switches, one pending and one unavailable. Toggling answers after a moment. One setting is refused: the switch returns and a toast gives the reason.
- **Play tests** for the names, states and descriptions of every variant.
- **Browser flows:** a press on the text toggles the switch, `Space` toggles and the focus stays through pending, a second press while pending does nothing, the reason appears by keyboard and by pointer, the arrows in a radio group skip an unavailable choice, the breadcrumb at four widths and its menu by keyboard.
- **Pictures** in both themes: all switches and radios on one sheet, the settings at 720 px and at 360 px, the breadcrumb at four widths on one sheet.

### Text edit and item title (`text-edit.tsx`)

```ts
type TextEditProps = {
  readonly label: string
  readonly value: string
  readonly multiline?: boolean
  readonly validate?: (value: string) => string | undefined
  readonly onCommit: (value: string) => void
  readonly onClose: (by: 'key' | 'leaving') => void
}

type ItemTitleProps = {
  readonly children: string
  readonly label: string
  readonly editLabel: string
  readonly requiredText: string
  readonly error?: string
  readonly savingText?: string // while the server answers; the title cannot be edited then
  readonly onSave: (title: string) => void
}
```

- **Use.** `TextEdit` is the editor of a text that people change where they read it, such as in a `Field`. It keeps its own draft. The caller shows it while editing and removes it on `onClose`.
- **Saving.** `Enter` saves, or `Ctrl+Enter` and `⌘+Enter` with `multiline`. Leaving the editor saves a valid text and drops an invalid one. Switching windows is not leaving. `Escape` keeps the old text. `onCommit` comes only for a changed text without an error, before `onClose`. `Enter` with an invalid text keeps the editor open and shows the reason.
- **Input methods.** While one is composing, no key saves or closes.
- **Focus.** After a key, `by` is `key` and the focus goes back to what opened the editor. After `leaving` the focus stays where the person put it.
- **`ItemTitle`** shows the title of an item as a heading with a pencil button and edits it with `TextEdit`. It removes spaces at both ends and refuses an empty title with `requiredText`. `error` says why the last title was refused.
