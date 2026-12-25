# The calendar

This document specifies the calendar: work items on the days of a month or a week. It sits under the [view toolbar](view-query.md), like the table, the Gantt chart and the board.

## Decisions

- **It answers "what is due when".** The Gantt chart shows how items depend on each other. The calendar shows the days, so it has no lines and no hours.
- **An item is a bar over its days.** It goes on in the next week when it has to. The end that is cut off has no rounded corner.
- **A day never hides that there is more.** A week shows as many bars as fit. The last line of a crowded day then says how many are left, and opens all items of that day.
- **The list of a day is the way for the keyboard.** Every item can be reached and opened there. The bars themselves are no stops for the Tab key.
- **The server decides every date.** The calendar reports the dates that a person asked for. The caller shows them as pending and then shows the result.
- **No drawing by hand.** Seven columns and the lines of a week are static grid classes. Nothing is measured but the height that decides how many lines fit.

## Package

`@aster/calendar` in `packages/calendar` holds the calendar. It may import `react`, `@aster/ui`, `@aster/tokens` and `@aster/grid`. It is a heavy package: the application loads it on demand.

The frame, a day, a bar and the list of a day live in `@aster/ui`, in the files `calendar-*.tsx`. They know nothing about dates that change.

## Interface

`Calendar` is controlled. The caller owns the shown day, the scale and the items.

| Property                            | Meaning                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `day`, `onDayChange`                | The day of the cursor. Its month or its week shows.                            |
| `scale`                             | `month` or `week`                                                              |
| `items`                             | The items that touch the shown days, in the order of the view                  |
| `onRangeChange`                     | Reports the first and the last shown day, so the caller can load them          |
| `loading`                           | The items of the shown days are not all here yet                               |
| `opened`, `onOpen`                  | The item in the detail drawer, and the wish to open one                        |
| `onReschedule`                      | Asks for new dates. Without it, nothing can be dragged.                        |
| `onCreate`                          | Asks for a new item on a day. Without it, no day offers one.                   |
| `calendar`, `today`, `weekStartsOn` | Days off, the current day and the first day of a week                          |
| `labels`                            | Every text, also the names of months and days. The calendar knows no language. |

An item says with `editable` whether this member may move it, and with `pending` that the server has not answered yet. A pending item cannot be moved again.

## Order and lines

`packWeek` gives each bar a line. Items that begin earlier come first, then longer ones, then the order of the view. A bar keeps one line for the whole week. When a day has more bars than lines, its last line becomes the count of the hidden ones.

## Keyboard

| Key                    | Effect                                                         |
| ---------------------- | -------------------------------------------------------------- |
| Arrow keys             | The day before or after, the same day a week before or after   |
| `Home`, `End`          | The first and the last day of the week                         |
| `Page Up`, `Page Down` | The month or the week before or after. With `Shift`, the year. |
| `Enter`, `Space`       | Opens the list of the day                                      |
| `Escape`               | Closes the list, or gives up a drag                            |

Dragging has the dates in the detail drawer as its equal for the keyboard.

## Dragging

Only a mouse or a pen drags. A finger scrolls. A bar moves by whole days, and its first or last end changes one date. The old place stays visible until the drop. The new place takes the first free line of its days, or the last one, and moves no other bar. So a person always sees what they are dragging. Leaving the calendar and coming back without the button gives the drag up.

## Tests

The calculations have unit tests in `tests/unit/calendar-view.test.ts`. The stories in UI/Calendar show each state, and `Keys` covers the keyboard. `tests/browser/calendar.ts` drags with a real mouse and holds the pictures.
