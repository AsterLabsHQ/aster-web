# The board

This document specifies the board: work items as cards in columns. It sits under the [view toolbar](view-query.md), like the table and the Gantt view.

## Decisions

- **Columns are the first level of grouping of the view.** The caller delivers them in the order of the field: workflow nodes, options or people. Nobody reorders columns by hand, so a board and a table of the same view agree.
- **The server decides every move.** The board reports what a person asked for, shows it as pending and then shows the result. It never assumes that a workflow step succeeded.
- **Each column loads its own window.** A column with 4,000 cards costs as much as one with 40.
- **A card shows, the detail drawer edits.** A card has no buttons of its own. This keeps it quiet, and a screen reader can read it as one option.
- **Three parts.** B1: reading, keyboard and selection. B2: moving cards. B3: swimlanes. Each part is complete in itself, and no part leaves a placeholder for the next.

## Package

`@aster/board` in `packages/board` holds the board. It may import `react`, `@aster/ui`, `@aster/tokens` and `@aster/grid`. From the grid it takes the selection model, `useWindow` and the mounted-row cache, as the timeline does. It is a heavy package: the application loads it on demand.

Parts without product meaning live in `@aster/ui`: the card, the column frame and the collapsed strip.

Pass the open card id in `opened`. The board waits for `locateCard` and any drag to finish, then reveals the latest card without taking focus. A collapsed column or lane keeps its state and shows the mark on its header. A new result still resets the board. It does not follow the same id again. On close, focus the element in `focusRef` to continue from the active card or header.

## B1: reading

### Interface

```ts
type BoardColumn = {
  readonly id: string
  readonly title: string
  readonly mark?:
    | { readonly kind: 'option'; readonly hue: OptionHue }
    | { readonly kind: 'icon'; readonly icon: IconName }
    | ({ readonly kind: 'person' } & GridPerson)
    | { readonly kind: 'unassigned' } // the column of cards without a person
    | undefined
  readonly count: number // all cards of the column, loaded or not
  readonly limit?: number | undefined // work in progress
  readonly collapsed: boolean
  readonly addable: boolean
}

type BoardFact = {
  readonly field: string
  readonly icon: IconName
  readonly content:
    | Exclude<CellContent, { kind: 'link' } | { kind: 'empty' }>
    | { kind: 'number'; text: string }
}

type BoardCard = {
  readonly id: string
  readonly key: string // "WEB-12"
  readonly title: string
  readonly type: WorkItemType
  readonly priority?:
    { readonly label: string; readonly hue: OptionHue } | undefined
  readonly facts: readonly BoardFact[] // the fields that the view shows, in its order
  readonly person?: GridPerson | null | undefined
  readonly note?:
    | { readonly text: string; readonly tone?: 'destructive' | 'warning' }
    | undefined
  readonly agentText?: string | undefined // set while an agent works on the item
}

type BoardList = { readonly columnId: string; readonly laneId?: string }

type BoardProps = {
  readonly label: string
  readonly resultKey: string
  readonly columns: readonly BoardColumn[]
  readonly cardIds: (
    list: BoardList,
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  readonly locateCard: (
    id: string,
  ) => (BoardList & { readonly index: number }) | undefined
  readonly getCard: (list: BoardList, index: number) => BoardCard | undefined // undefined: loading
  readonly onRangeChange: (list: BoardList, start: number, end: number) => void
  readonly onOpen: (cardId: string) => void
  readonly onColumnToggle: (columnId: string) => void
  readonly onAdd?: ((preset: Partial<BoardList>) => void) | undefined
  readonly selection: GridSelection
  readonly onSelectionChange: (selection: GridSelection) => void
  readonly bulkBar?: GridBulkBar | undefined
  readonly labels: BoardLabels
}
```

Only loaded cards supply an id, through `getCard`. The caller looks up positions in the windows it has received. `locateCard` returns `undefined` when the card left the result or its position is unknown.

Keep `getCard` stable while the data is unchanged, and replace it when cards load or change. A new `resultKey` means another result: the board returns to the start, drops the active card and keeps no measurements. `onRangeChange` has the contract of the grid: zero-based, half-open, only on a change, and `[0, 0)` for a column that is collapsed or scrolled out of the board.

### Layout

- **The board** fills its container and scrolls sideways. Columns are 288 px wide, 12 px apart, with 16 px before the first and after the last.
- **A column** stands on `background` without a box. Its fixed header stays above the cards and shows the mark, the title at weight 500, the count, the collapse button and Add in that order. Add ends at the right edge of the cards. The title truncates, the count never does.
- Both header buttons use `muted-foreground` and turn `foreground` on hover. The collapse button uses `FoldHorizontal`. Reserve its space and show it when the column has hover or focus, and on devices without hover.
- **The count** shows `count`, or `count / limit` when there is a limit. Over the limit it uses `warning-text`. Its label and tooltip use the same words, such as “6 items, 2 over the limit”.
- **A collapsed column** is a borderless 44 px strip on `muted`. Below the mark, the count stands upright on one line, followed by the title in vertical writing. The whole strip is a button that opens the column.
- **Cards** are 8 px apart on `card` with `border` and `rounded-md`, with 12 px of padding.
  1. The type icon, the key in `muted-foreground` and the priority as a `Tag` at the end share a baseline. The key starts 8 px after the icon. The icon and its replacement checkbox occupy the same box and line up with the left edge of the title, tags and avatar. Nothing shifts on hover.
  2. The title in `text-body` at weight 500, at most two lines. A title that is cut shows in full in the shared tooltip.
  3. The facts use grid cell drawing in one wrapping row. Omit the row when empty. Text, dates and numbers show the field icon in `muted-foreground` before the value. Other facts have no field icon. Include the field and value together in the option name and shared tooltip, such as “Estimate 2 hours”. A running agent shows its text in a `Tag` with the `Bot` icon here.
  4. The avatar and the name, and the note at the end. When `person` is `undefined`, the view hides people. For `null`, show `User` in a dashed circle the size of the avatar and “Unassigned” (未分配), both in `muted-foreground`.
- **Compact density** takes 8 px of padding and 6 px between cards.
- **States of a card:** hover uses `shadow-raised` at once. Selected uses `selected` at rest and `selected-hover` on hover, with a `primary` border in light mode and `selected-foreground` in dark mode to keep 3:1 contrast. The active card has the 2 px `ring` outline only while the board has the focus.
- **Loading** cards are skeletons of the estimated height. They never change the height of what is above the first visible card.
- **An empty column** says "No items" in `muted-foreground` under its header.

### Scrolling

- Each column scrolls on its own, and the board scrolls sideways. The wheel over a column scrolls the column. With `Shift`, or with a sideways gesture, it scrolls the board.
- Both directions are virtual. Columns use an overscan of one, cards an overscan of four. Cards are measured, because their height depends on the title and the facts.
- Within the same `resultKey`, keep the top edge of the first visible card at the same pixel when cards above it change, arrive, leave or move. Before paint, use `locateCard` to find its new position by id. Keep that edge fixed as estimates give way to measured heights. If the card left the column or its position is unknown, use the next visible card whose position in the column is known. If none remain, keep the scroll position. At scroll position zero, leave the column at the top so a new first card comes into view.
- A column that scrolls out of the board keeps its scroll position and its measurements until `resultKey` changes. For a sideways arrow, mount the destination and restore its position before choosing the nearest card by height.
- Scrolling renders only the cards that enter, as in the grid. Nothing animates during a scroll.

### Keyboard and accessibility

The board is a `group` with its label. An empty column names its collapse button with the title and count and shows the empty message. A listbox needs an option, so each nonempty open column is a multi-select `listbox` named by its title and count. Each card is an `option` with `aria-posinset` and `aria-setsize` of the whole column. The focus is on the listbox, and `aria-activedescendant` names the active card.

The board is one tab stop for the cards. `Shift+Tab` from there reaches only the active column's header buttons, first Add when present, then Collapse.

| Key                              | Action                                                                                                |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `ArrowUp`, `ArrowDown`           | The card above or below                                                                               |
| `ArrowLeft`, `ArrowRight`        | The card at the same height in the next column, the header of an empty column, or the collapsed strip |
| `Home`, `End`                    | The first or last card of the column                                                                  |
| `Ctrl+Home`, `Ctrl+End`          | The first card of the first column or the last card of the last column                                |
| `PageUp`, `PageDown`             | One page of the column                                                                                |
| `Enter`                          | Open the card, or open a collapsed column                                                             |
| `Space`                          | Select or deselect the card                                                                           |
| `Shift` + `ArrowUp`, `ArrowDown` | Extend the selection inside the column                                                                |
| `Ctrl+A`                         | Select every card of the result                                                                       |
| `Escape`                         | Clear the selection                                                                                   |

- **Pointer:** a click opens the card. `Ctrl` or `Cmd` with a click selects it, `Shift` with a click extends inside the column. On hover, and while anything is selected, a checkbox takes the place of the type icon. It is for the pointer only and hidden from assistive technology, because `Space` does the same.
- When a pointer range crosses a gap, ask `cardIds` once for the whole half-open interval. Use the grid's [selection rules](grid.md). After 300 ms show a spinner at the clicked checkbox. Another selection change, `Escape` or a new result cancels the request. Rejection keeps the selection and the caller reports the error. With `Shift` and a vertical arrow, stop at the last loaded card and reveal it so more cards load.
- **The bulk bar** is the one of the grid, at the bottom of the board. It leaves the last card of every column reachable.
- **Changes underneath** never reveal the active card. Reveal it only on a key, a press or focus returning. Follow its id to a known position in an open column. If it leaves or its position is unknown, activate the card at its former index. While loading, the active position has no id. It gains one on delivery.

### Stories and tests

- **Story `Board`** loads each window after a short delay from the view toolbar story server. Five columns cover a count of 4,000, an empty column, one over its limit and one collapsed. Show all types, an agent and an overdue item. In every story a note shares its row with a person or the unassigned label.
- **Story `WithToolbar`** keeps the toolbar's 16 px page inset and runs the board edge to edge. The toolbar and first card align. Use the same query as the table story. The first group of the query gives the columns, and Status gives them when there is no group.
- **Stories `Loading` and `Narrow`:** skeletons that resolve; a board of 480 px.
- **Unit tests:** the neighbor at the same height, selection ranges, windows and range reports.
- **Browser tests:** each key, the pointer rules, the scroll position of a column after it left the board, a collapsed column, a title that is cut, and one cost test: scrolling renders only the cards that enter.
- **Pictures** in both themes: the board, selection with the bulk bar, the toolbar page, narrow.

## B2: moving cards

```ts
type BoardMove = {
  readonly cardIds: readonly string[]
  readonly to: BoardList
  readonly place:
    | { readonly kind: 'sorted' }
    | { readonly kind: 'start' | 'end' }
    | { readonly kind: 'between'; readonly after?: string; readonly before?: string }
}
type BoardMovingLabels = {
  readonly moveTo: string
  readonly up: string
  readonly down: string
  readonly sortedBy: string
  readonly pending: string
  readonly moved: (
    cards: { readonly key: string; readonly count: number },
    destination: { column: string; lane?: string } | { lane: string; column?: never },
  ) => string
}
// added to BoardProps
readonly moving?: {
  readonly order: 'manual' | 'sorted' // sorted: a person chooses only the column
  readonly targets: (
    cardIds: readonly string[],
    signal: SearchSignal,
  ) => Promise<BoardTargets>
  readonly onMove: (
    move: BoardMove,
    settle: (result: 'accepted' | 'refused') => void,
  ) => void
  readonly labels: BoardMovingLabels
}
```

- **Dragging.** A mouse or pen moves 4 px to start a drag. A touch swipe scrolls natively. Holding for 400 ms within 8 px starts a drag and stops that touch from scrolling. The picture stays under the pointer at the original grab point. It shows a count for several cards. The originals stay in place at reduced contrast. Escape, lost capture, window blur or a new result cancels the drag.
- **Selection.** Dragging a selected card or choosing "Move to" on it moves the whole selection. Other drags and the up and down commands move one card. The board requests the IDs of unloaded selected cards before offering a drop.
- **Manual order.** A line above the drag picture marks the gap between measured cards and tracks changes as cards load. A gap needs a known neighbor or a column boundary. Moving cards never serve as their own neighbors.
- **Sorted order.** An outline sits 4 px outside the column where space allows. A hint names the sort. Pending cards appear first until the server gives their positions.
- **Unchanged order.** The board shows no line or outline and sends nothing if the drop would leave the order unchanged. In sorted order only the destination list matters. When unloaded cards prevent the comparison, the server decides.
- **Forbidden columns.** Once targets arrive, the whole column fades to disabled opacity over `duration-fast`, even when collapsed. The reason appears under the pointer. A forbidden drop sends nothing. Until targets arrive the server decides.
- **Edges.** The shared edge-scroll helper scrolls a column vertically and the board sideways. A collapsed column opens after 600 ms under the pointer.
- **Keyboard and context menu.** `M` opens the APG "Move to" menu from the active option. The first enabled item has focus. Columns show marks and any reasons. A check marks the disabled column containing all moved cards. A manual menu move goes to the start. "Move up" and "Move down" or `Alt+ArrowUp` and `Alt+ArrowDown` change manual order. The context menu offers the same commands. Focus follows the moved card. The board avoids `Ctrl+Shift` and `Alt+Shift` because Windows uses them to switch input languages.
- **Pending moves.** Only pending cards cannot move again. The board applies waiting moves in submission order to each new result. Until the reply, keep the moved cards available at their source positions through `getCard` and `locateCard`, even when the source window closes. A later move can name an earlier card as its neighbor. If one neighbor leaves the column, the other still locates the gap. If all known neighbors are pending and leave, the later card stays in the gap between the surrounding cards.
- **Replies.** Each call to `onMove` gets its own `settle` callback. Call it once with the matching data update and supply the moved positions through `locateCard`. The board announces each accepted move. `moved` gets the key of the active card and the number of moved cards, so the text can say how many cards moved. It names the changed column, lane or both. A reorder names the column. On refusal only that move is removed. The data changes immediately and the picture returns over `duration-base` unless motion is reduced. The caller explains a refusal in a toast. If a step needs more input the caller opens a dialog and settles the move as refused on cancellation.

## B3: swimlanes

A second field gives the lanes, such as one lane per person. The list of a project chooses it in its [board settings](work-items.md). In the stories it is the second level of grouping. A lane holds the same columns as the board. Where a lane meets a column there is a **cell**. A third level of grouping has no meaning on a board and is ignored.

### Interface

```ts
type BoardLane = {
  readonly id: string
  readonly title: string
  readonly mark?: BoardColumn['mark']
  readonly count: number // all cards of the lane
  readonly counts: ReadonlyMap<string, number> // by column, a missing column has none
  readonly collapsed: boolean
  readonly addable: boolean
}
// BoardProps adds these together
readonly lanes?: readonly BoardLane[]
readonly onLaneToggle?: (id: string) => void

type BoardTargets = {
  readonly columns: ReadonlyMap<string, { readonly reason: string } | 'allowed'>
  readonly lanes?: ReadonlyMap<string, { readonly reason: string } | 'allowed'>
}
```

`lanes` and `onLaneToggle` come together, as one type with both or neither. Add is optional in both layouts. It receives a column preset in a column header and a lane preset in a lane header. Supply `labels.showMore(count)` for the next batch.

### Layout

- **One scroll element** for both directions. The row of column headers stays at the top, on `background`. Below it, the header of the current lane stays at the top of its lane. Its content stays at the left edge while the board moves sideways.
- **A lane header** is 36 px high with a `border` line above it: a chevron, the mark, the title, the count, and Add at the end of the group, not at the end of the board. The space between two lanes is 16 px.
- **A cell** is a column of cards without a box. An empty cell stays empty: a text in each one would repeat itself over the whole board.
- **A cell shows its first 10 cards,** then a ghost button such as "Show 20 more". One long cell must not push the next lane out of reach. Each press reveals up to 20 cards. The label gives the number the press will reveal. The board keeps the number per cell until `resultKey` changes.
- **A collapsed lane** is its header. **A collapsed column** is a strip through all lanes. Its header shows the mark and an expand button with the title as a hint, and each cell shows its count.
- The count and the limit of a column header are those of the whole column.

### Scrolling

- Lanes are virtual, and so are columns. A mounted lane holds all shown cards of its visible columns in normal flow, so nothing inside a lane shifts when a card is measured. The lane is measured, with an overscan of one.
- The first visible lane keeps its pixel when lanes above it change, arrive or leave. Inside a lane a change moves only the cards below it in the same cell. The rule for the reading position of a single card belongs to boards without lanes, because several columns share one scroll position here.
- For each mounted cell, `onRangeChange` requests the shown cards plus up to two more. Leaving the window, closing a lane or removing it reports an empty range.

### Keyboard and accessibility

Each lane is a `group` named by its title and count. Each cell with cards is a `listbox` named by column, lane and count. The whole board stays one tab stop.

| Key                                   | Action                                                                                 |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| `ArrowUp` on the first card           | The header of the lane                                                                 |
| `ArrowDown` on the last shown card    | "Show more" when there are more, otherwise the header of the next lane                 |
| `ArrowUp`, `ArrowDown` on a header    | The last card above, or the first card below, in the column where the person came from |
| `ArrowLeft`, `ArrowRight` on a card   | The card at the same height in the next column that has cards in this lane             |
| `ArrowLeft`, `ArrowRight` on a header | Collapse or expand the lane                                                            |
| `Enter`, `Space` on a header          | Collapse or expand the lane                                                            |
| `Home`, `End`                         | The first or last shown card of the cell                                               |
| `Ctrl+Home`, `Ctrl+End`               | The first card of the first lane or the last shown card of the last lane               |

- After "Show more" the focus goes to the first new card. A column without cards in any lane keeps its header reachable as in B1.
- Selection, the bulk bar, `Enter` and `Space` on a card work as in B1. A range with `Shift` stays inside its cell. A selected card in a collapsed lane stays selected.

### Moving

- A drop in another lane changes the lane's field, a drop in another column the column's field, and a drop across both changes both in one request. The server decides it as one step: both or neither.
- A cell accepts a drop when its column and its lane both do. The reason of the column comes first. A card's own column and own lane never need permission.
- A forbidden lane fades as a forbidden column does. A collapsed lane opens after 600 ms under the pointer, like a collapsed column.
- A drop below the last shown card, when there are more, goes directly after that card.
- `Alt+ArrowUp` and `Alt+ArrowDown` stay inside the cell. Until the neighbors of the new position load, the key and menu commands are disabled without an announcement. "Move to" sends one request with only `to.columnId`. Each selected card keeps its lane. Waiting cards appear first in each destination cell, in selection order. One reply settles them all. For every move and reply, show enough cards to keep the active moved card in view. A pointer drop includes `to.laneId` and moves the entire group to that lane.

### Stories and tests

- **Story `Swimlanes`:** five columns and 120 lanes of people, an unassigned lane, one cell with 400 cards, empty cells in allowed and forbidden columns, a collapsed lane and a collapsed column. **`WithToolbar`** uses the second group of the query as lanes.
- **Unit tests:** the path of every key over lanes, empty cells, collapsed lanes and "Show more"; the targets of a cell; what a drop sends.
- **Browser flows:** the sticky headers in both directions, the pixel of the first visible lane when lanes above change, "Show more" by mouse and keyboard, a drag across lane and column at once, a forbidden lane, a lane that opens during a drag, an empty cell, the line above the picture, a selection across lanes, focus after eviction, edge scrolling in both directions in one scroll element, and the render count while lanes scroll.
- **Pictures** in both themes: swimlanes, swimlanes scrolled both ways, a drag over another lane, narrow.
