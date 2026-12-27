# Sprints

A sprint is a work item of a type that the server marks as a sprint type. It groups other items through a relation and reports how they go. The pages, the numbers and the move are in `@aster/work-items/sprints`.

## Where it shows

| Place                                      | Part             | What it shows                                                                          |
| ------------------------------------------ | ---------------- | -------------------------------------------------------------------------------------- |
| `/s/$spaceId/p/$projectId/sprints`         | `SprintsPage`    | All sprints of a project by state: active, planned, completed. Each has its progress   |
| `/s/$spaceId/p/$projectId/sprints/$sprint` | `SprintPage`     | One sprint. Its items open in the drawer                                               |
| The tab **Sprint** of an item              | `SprintOverview` | The same as the page of the sprint, for an item whose type `isSprint`. Items are links |
| The header of a project                    | A rocket button  | Leads to the sprints. It is only there when the project has a sprint type              |

In a list of a type that a sprint type plans, the filter offers **Sprint**: the active ones, whichever these are when somebody looks, single sprints, and items without one. It is a property of the query and no field, so the table has no column for it.

`SprintsPage` and `SprintPage` know no addresses and no transport. The app passes `api`, `linkTo`, the types and the drawer. `apps/web/src/server/sprints.ts` is the only adapter.

## The numbers

- The counts come from the server and are never computed from the rows. They leave out items that the person cannot see, so two people can see different numbers.
- A sprint that has not started only has what is planned. There is no chart yet.
- The chart starts with what the sprint had at its start. After that, each day has the numbers it closed with. The last one is the current day.
- A day without a known status has a gap in the chart and says **Unknown** in the table. When part of the history is missing, a note says so.
- The even pace leads from the start to nothing on the planned end. Without a planned end, or with one more than a year away, it is not there.
- `burndown.ts` has the days and values, `burndown-texts.ts` the words for the chart and the table. Both read the same points.

## Moving what is not finished

`MoveUnfinishedDialog` moves all unfinished items to another sprint of the same type, or out of every sprint.

- The dialog reads the revision of the sprint first and the numbers after it. A change in between is refused instead of going unseen. After a refusal, the dialog reads both again and keeps the choice of the person.
- It suggests the first planned sprint. A sprint that is over never appears.
- The server takes a part of the items at a time. The adapter goes on with the new revision until nothing is left or nothing more can move.
- Items that cannot be moved stay, and the result says how many. The dialog never claims that everything moved.
- A person with read access does not get the button. The server decides about each item.

## Limits

- The type of a sprint and its relation are set on the server. The project settings show no field for them yet.
- Single items join or leave a sprint through their links.
- The page shows 100 items and more on request. The server reports at most 1,000.

## Stories and tests

`UI/TrendChart` shows the chart, the cards and the table in both themes. `tests/unit/trend-scale.test.ts` covers the axis and the drawn lines, `tests/unit/sprints.test.ts` the days, groups, refusals and the move in parts. The browser flows in `tests/browser/sprint-flows.ts` cover the list, the hint of a day, the table, a stale move, items that stay, the drawer and a viewer.
