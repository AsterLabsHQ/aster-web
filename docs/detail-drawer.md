# Detail drawer

The drawer shows one work item beside the list it came from. The list stays in use: a person opens another item, sorts or selects without closing the drawer first. The work has two parts: the lists learn which item is open, then the drawer itself.

## The open item in a list

The person must see which row or card the drawer shows, and go on from there after closing it.

```ts
// Grid, and Timeline with item rows
readonly opened?: { readonly id: string; readonly index: number }
// Board, which finds the card with `locateCard`
readonly opened?: string
// all three
readonly focusRef?: Ref<HTMLElement>
```

- **Look.** One sign for all lists: a line of 2 px in `selected-foreground` at the start edge of the row or card. The row also has the `table-row-hover` fill, across both panes of a Gantt chart. In a grid the line stands before the first pinned cell and stays there while the columns scroll. The line takes no space. It sits inside the outline when the two meet. Selection keeps its fill.
- An item can be open, selected and active at once. Each of the three must stay visible, in both themes. Hover shows on a card in every state. On an open or selected row it changes nothing, because the row already has a fill. Show all combinations on one sheet.
- **Following.** When the id of `opened` changes, the list makes that item active and brings it into view, without taking the focus and without an animation. The active column of a grid stays. When the item is active already, because the person opened it from this list, nothing moves.
- **Nothing else scrolls.** A new `index` for the same id, a new result, or loading rows only moves the sign with its item. The board still resets on a new result as specified in [Board](board.md). It does not scroll back to the open card. When `opened` goes away, the sign goes and the active item stays.
- An item that is not loaded yet is brought into view by its index, and gets the sign when it arrives. In the board an item without a known position changes nothing until its position is known. An item in a collapsed column or lane does not open it: the collapsed strip or lane header takes the sign.
- **An edit or a drag in progress wins.** While a cell is edited or a card is dragged, following waits until that ends, and then goes to the latest item only.
- **`focusRef`** points to the element that takes the focus for this list: the table, or the list of cards with the active card. It follows when that element changes. Focusing it goes on at the active item.
- **Assistive technology:** the row or card has `aria-current="true"`.

### Stories and tests

- **Story `UI/Grid` → `Opened`** and **`UI/Board` → `Opened`:** the list with a small panel below it that names the open item and has previous, next and close. Opening an item in the list fills the panel. Previous and next follow the order of the list, also to items that are not loaded. Close focuses the list through `focusRef`. The Gantt chart gets the same panel in an existing story with item rows, if one fits, otherwise in its own.
- **Unit tests:** when following happens and when it does not.
- **Browser flows:** next to an item far outside the window in all three lists, the focus that stays on "Next" while the list follows, the arrows after closing that go on from the open item, a new order of the rows that scrolls nothing, following that waits for an open editor, an open item in a collapsed lane.
- **Pictures** in both themes: the sheet with all combinations for rows and for cards, the Gantt chart with an open row.

## The drawer (`detail-drawer.tsx`)

```ts
type DetailDrawerProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string // names the dialog, such as "WEB-3 Refresh the project overview"
  readonly itemKey: string // the identity of what is shown
  readonly breadcrumb: ReactNode
  readonly actions?: ReactNode
  readonly focusRequest?: object | undefined
  readonly width?: number | undefined
  readonly onWidthChange: (width: number) => void
  readonly returnFocus: RefObject<HTMLElement | null> // the `focusRef` of the list
  readonly labels: {
    readonly close: string
    readonly resize: string
  }
  readonly children: ReactNode // one `DrawerBody`
}
```

`DrawerBody` takes the content and an optional `footer`, such as the comment composer. Give it the item as its key, so another item starts at its top. The state of an item can live below the drawer, and the drawer stays while the item loads.

- **Base UI `Drawer`** keeps the list interactive and stays open on a press outside. Below `lg` (60rem) it covers the list and becomes modal. It fills the window there, so it needs no `scrim`.
- **Place and surface:** 12 px from the top, right and bottom edge, `popover` with `rounded-xl` and `shadow-floating`, on `z-drawer`. Dialogs, menus and toasts stay above it.
- **Width:** 580 px at first, at least 480 px, at most half of the window. The left edge is a resize handle with the keys of the other handles, where `ArrowLeft` makes the drawer wider. Omit the initial width to use the measured token. The caller stores the width after a resize. Tab reaches the handle. Left widens and Right narrows by 8 px, or 32 px with Shift. Home and End set the minimum and maximum. The full-width drawer has no handle.
- **Three parts:** a header of 52 px, a body that scrolls, and an optional footer. The header gets its lower `border-subtle` line only when the body is scrolled, the footer its upper line only when there is more below.
- **Header:** the breadcrumb, actions and close. The breadcrumb gives way first.
- **Motion:** it enters with a fade and 24 px from the right over `duration-slow` and leaves over `duration-fast`. When another item replaces the shown one, the drawer stays where it is, and only the body fades in over `duration-fast`, from its top. Reduced motion keeps only the fades.

### Focus

- Opening moves the focus to the drawer itself, so that a screen reader reads the title and the first `Tab` goes to the header.
- Each change of `itemKey` focuses the drawer, whether the person opened the item from the list or followed a link in the body. Pass a fresh `focusRequest` when reopening the same item or retrying a failed load.
- `Escape` closes the drawer, unless an open popup, an edited field or a drag uses the key. A list outside the drawer keeps its own `Escape`.
- Closing returns the focus to the list through `returnFocus`. The list has made the item that was shown last its active one, so the arrows go on from there.

### Stories and tests

- **Story `UI/Detail drawer`, `Item`:** the grid of work items with a drawer that shows a whole item: breadcrumb, actions, title, status line, the workflow with the card of its node, section tabs, fields in two columns with editing, a Related section linking to an item far outside the visible rows, and a footer. **`Board`:** the same drawer from the board. **`Loading`** keeps the title and status in place above skeletons for the workflow, node card, tabs, fields and description. Only screen readers hear the loading message. **`Failed`** offers a retry.
- **Browser flows:** open from the grid by keyboard and by pointer, reopen the same item, open another item, follow the related link and check the active row, focus and scroll position, check that loading leaves the title and status in place, `Escape` at each level (popup, field, drawer), the focus after closing, also when the row has left the window, resizing by pointer and keys, the modal form below `lg`, selecting rows while the drawer is open, the lines of the header and the footer while scrolling.
- **Pictures** in both themes show the item at 1440 px, the scrolled body, below `lg`, loading and failed. Open with the pointer. One more picture shows the keyboard focus ring in one theme.
