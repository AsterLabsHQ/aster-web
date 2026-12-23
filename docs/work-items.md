# Work items

The main page of a work item type, such as requirements or bugs: one query, shown as a table, a Gantt chart or a board, with the detail drawer beside it. `@aster/work-items` in `domains/work-items` puts the parts together. The parts have their own contracts: [the grid and the timeline](grid.md), [the board](board.md), [the view toolbar](view-query.md), [the drawer](detail-drawer.md), [the workflow](node-flow.md), [the activity](activity.md) and [the composer](editor.md).

## Decisions

- **One query, three views.** Filter, sort, groups and search stay when a person changes the view. The table and the Gantt chart share one answer.
- **The caller owns the data.** The page knows neither the server nor a cache. It shows what it gets and reports what a person wants.
- **An edit shows at once, a refusal says why.** The caller shows the new value while it saves, and restores the old one when the server refuses.
- **A view loads when it is shown.** The page itself loads no grid, timeline or board.

## Interface

```ts
type WorkItemsPageProps = {
  readonly title: string
  readonly type: WorkItemType
  readonly space: string
  readonly sidebarButton?: ReactNode
  readonly source: WorkItemsSource
}
```

`source` holds everything that the page shows and changes:

| Part                             | Meaning                                                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `locale`, `today`, `calendar`    | Language, the current day and the working days                                                                 |
| `schema`                         | Statuses, priorities, labels and people. `done` marks the statuses that end an item.                           |
| `view`, `onViewChange`           | The shown view                                                                                                 |
| `query`, `onQueryChange`, `busy` | The [query of the view](view-query.md), and whether its answer is on the way                                   |
| `rows`                           | The answer for the table and the Gantt chart, in the order of the server                                       |
| `board`                          | The answer for the board: columns, optional lanes, cards, the targets of a move and the move itself            |
| `onChange(changes)`              | Saves fields of one or more items. It resolves to the reason when the server refuses, otherwise to `undefined` |
| `onBulkChange(selection, patch)` | Changes every item in a selection. A selection of all rows holds for the answered query.                       |
| `onCreate(list)`                 | Creates an item, on the board with the column and the lane where the person pressed                            |
| `detail`, `onOpen(id)`           | The open item with its workflow, activity, comments and draft. `onOpen(undefined)` closes the drawer.          |

An owner that `schema.people.find` does not know shows as an unknown value, not as nobody. In a group of the board, `blank` marks the items without a value.

`rows.position(index)` is the number that stands before a row. It counts items, not the rows of groups.

The package also exports the hooks that turn the message catalog into the labels of other parts: `useViewLabels`, `useReorderLabels`, `usePickerLabels`, `useComposerLabels` and `useDateLabels`.

## Views

The files in `domains/work-items/src/views/` are the only ones in the domain that may import `@aster/grid`, `@aster/timeline` and `@aster/board`. Other files use only their types. `lazy-views.ts` loads each view with `import()`, and the architecture check refuses a static import of a file in `views/` from outside of it. `ViewLoader` shows a spinner meanwhile. When loading fails, it says so in place of the view and offers to try again. A view that was shown before is there at once.

- **Table:** title, status, priority, owner, schedule and estimate. The title stays at the start while the table scrolls.
- **Gantt chart:** the table with title, status and owner beside the bars. The first view shows today, and so does each change of the scale. An item without dates keeps its row and has no bar. An item with only one date has a bar of one day. An item that ends before it starts has no bar.
- **Board:** cards with key, title, priority, labels, estimate, owner and due date. A due date in the past says by how many days, unless the item is done.

A selection offers "Mark done" and "Assign to me". When the query changes, a selection of all rows ends and a selection of single rows stays. Leaving a view ends its selection.

## Saving

- **Cells and fields** show that they are saving until the answer is there. A refused one shows the old value and the reason until the next save of the same field, in the views and in the drawer. A toast says it too, so nobody misses a refusal after closing the drawer or changing the view. A request that fails without an answer counts as refused.
- **Undo and redo** work in the table and in the table beside the Gantt chart, for cells that the server accepted. An undo is a save like any other. Nothing happens while one of its cells or another step still waits, and a refused step can be tried again. The history lasts as long as the view is shown.
- **Dates in the Gantt chart** are saved when a person drops the bar or picks the dates. They are the same field as the schedule in the table.
- **Moving a card** goes through `board.onMove`, which settles as accepted or refused.
- **Bulk changes** end with a toast. After a refusal the selection stays, so the person can try again.

## The drawer

It stands beside every view and shows the title, the type and status, the [workflow](node-flow.md), and the tabs Details, Activity and Comments. The composer stays at the bottom on every tab.

- Every field opens its editor with a press or `Enter`. Text fields use `TextEdit`: `Enter` saves, in the description `Ctrl+Enter` or `⌘+Enter`, leaving the field saves a valid text too, and `Escape` keeps the old text.
- An estimate is a number of hours with at most four digits before the point and two after it. An empty one clears the estimate. A title is never empty.
- Opening the item that is already shown moves the focus into the drawer. Closing gives the focus back to the view.
- A person can correct their own comments. The draft of a new comment stays with its item in the caller.

## Limits

- The page has no state yet for an answer that failed to load, and no rights: everybody may change everything.
- The Gantt chart shows no dependencies, and a person cannot draw one there.
- Undo does not cover the drawer, moved bars, moved cards or bulk changes.

## Stories and tests

- **Story `Pages/Work items`:** `Table`, `Grouped`, `Gantt` and `Board` inside the workspace frame. A simulated server answers after 400 ms and refuses the title "fail".
- **Unit tests:** the format of an estimate, and timeline rows without a bar.
