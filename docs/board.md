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

type BoardProps = {
  readonly label: string
  readonly resultKey: string
  readonly columns: readonly BoardColumn[]
  readonly cardIds: (
    columnId: string,
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  readonly locateCard: (
    id: string,
  ) => { columnId: string; index: number } | undefined
  readonly getCard: (columnId: string, index: number) => BoardCard | undefined // undefined: loading
  readonly onRangeChange: (columnId: string, start: number, end: number) => void
  readonly onOpen: (cardId: string) => void
  readonly onColumnToggle: (columnId: string) => void
  readonly onAdd?: ((columnId: string) => void) | undefined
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
- **States of a card:** hover uses `shadow-raised` at once. Selected uses the `selected` fill with a `primary` border in light mode and `selected-foreground` in dark mode to keep 3:1 contrast. The active card has the 2 px `ring` outline only while the board has the focus.
- **Loading** cards are skeletons of the estimated height. They never change the height of what is above the first visible card.
- **An empty column** says "No items" in `muted-foreground` under its header.

### Scrolling

- Each column scrolls on its own, and the board scrolls sideways. The wheel over a column scrolls the column. With `Shift`, or with a sideways gesture, it scrolls the board.
- Both directions are virtual. Columns use an overscan of one, cards an overscan of four. Cards are measured, because their height depends on the title and the facts.
- Within the same `resultKey`, keep the top edge of the first visible card at the same pixel when cards above it change, arrive, leave or move. Before paint, use `locateCard` to find its new position by id. Keep that edge fixed as estimates give way to measured heights. If the card left the column or its position is unknown, use the next visible card whose position in the column is known. If none remain, keep the scroll position. At scroll position zero, leave the column at the top so a new first card comes into view.
- A column that scrolls out of the board keeps its scroll position and its measurements until `resultKey` changes. For a sideways arrow, mount the destination and restore its position before choosing the nearest card by height.
- The window of a column takes its scroll element and its start from outside. With swimlanes the same window then runs inside the scroll element of the whole board.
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
  readonly toColumn: string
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
  readonly moved: (key: string, column: string) => string
}
// added to BoardProps
readonly moving?: {
  readonly order: 'manual' | 'sorted' // sorted: a person chooses only the column
  readonly targets: (
    cardIds: readonly string[],
    signal: SearchSignal,
  ) => Promise<ReadonlyMap<string, { readonly reason: string } | 'allowed'>>
  readonly onMove: (move: BoardMove) => void
  readonly pending: ReadonlySet<string>
  readonly labels: BoardMovingLabels
}
```

- **A drag** starts after 4 px with a mouse or pen. On a touch screen a swipe scrolls the dominant axis. A hold of 600 ms starts the drag. A picture of the card follows the pointer, with the number of cards when several move. The cards stay in their old place at reduced contrast.
- **Manual order:** a line shows the place between two cards. **Sorted:** the whole column is outlined and says by what it is sorted.
- **Forbidden columns** turn `sunken` as soon as the targets are known and give the reason under the pointer. A drop there sends nothing. Until the targets are known, every column accepts the drop, and the server decides.
- **After the drop** the cards are at their new place, marked as pending, until the caller delivers new columns. A refusal moves them back over `duration-base`, and the caller explains it in a toast. A step that needs more input opens the caller's dialog. Closing the dialog moves the cards back.
- **By keyboard:** `M` opens the menu "Move to" with the columns, their marks and the reasons. `Alt+ArrowUp` and `Alt+ArrowDown` move a card inside its column when the order is manual. The board avoids `Ctrl+Shift` and `Alt+Shift`, because Windows uses them to switch the input language.
- **At the edges** the column scrolls up and down and the board sideways, with the shared edge-scroll helper. A collapsed column opens after 600 ms under the pointer.

### Move details

- Dragging a selected card moves the selection. Other drags and the up and down commands move one card. The context menu offers the same commands as the keyboard.
- The APG menu opens from the active option. A manual menu move goes to the start. A sorted move shows the pending cards first until the server gives their positions.
- When a selection includes unloaded cards, the board asks for their IDs before offering a drop. A manual gap needs a known neighbor or a column boundary. The line tracks the measured cards as they load. A moving card never serves as a neighbor.
- The caller adds all submitted IDs to `pending` immediately. It clears them with the next answer and supplies the moved positions through `locateCard`. The board accepts one move at a time. Only a confirmed change of position gets a success announcement.
- On refusal the visible picture returns over `duration-base`. The data changes at once. Reduced motion skips the picture.

## B3: swimlanes

The second level of grouping gives the lanes. A lane has a header across the board with its title, count and collapse button, and the same columns below. The whole board then has one scroll element, the column headers stay at its top, and lanes are virtual. A move to another lane changes both fields in one request.
