# The view toolbar

This document specifies how people filter, sort, group and search a list of work items. The same toolbar sits above the table, the Gantt view and later the board.

## Decisions

- **The server does the work.** The toolbar edits a `ViewQuery`. The caller sends it and shows the result. The package never evaluates a query.
- **A change applies at once.** There is no Apply button. Choices apply immediately. Typed text and numbers apply 300 ms after the last key, on `Enter`, when the focus leaves, and when the panel closes. A composition of an input method never applies before it ends.
- **An unfinished condition filters nothing.** The panel keeps it as a draft, and the caller only receives complete conditions. Closing the panel drops what is unfinished.
- **Two levels.** A filter has one connector, all or any, for its conditions and groups. A group has its own connector and holds conditions only. This covers the cases of work management, and people can still read it.
- **Every active condition is visible** as a chip in the toolbar. Nobody has to open a panel to learn why rows are missing.
- **Nothing disappears silently.** A condition whose field or value no longer exists stays visible until a person removes it. Dropping it would show more rows than the view promises.

## Packages

`@aster/view-query` in `packages/view-query` holds the model, the panels and the toolbar. It may import `react` and `@aster/ui`, and domains and Storybook may import it directly. It is not a heavy package. The name avoids confusion with the query client that caches server data.

The parts without product meaning live in `@aster/ui`: `FilterChip`, `SearchField`, `ReorderList`, and the toolbar versions of existing parts.

`FilterToolbar` in `@aster/ui` shares one popover across Filter, Sort, Group and the chips. The overflow button opens the panel at the Filter button so the panel stays in place when the overflow count changes.

## The model (`packages/view-query/src/model.ts`)

```ts
type ViewField = {
  readonly id: string
  readonly label: string
  readonly icon: IconName
  readonly type: ViewFieldType
  readonly filterable: boolean
  readonly sortable: boolean
  readonly groupable: boolean
}

type ViewFieldType =
  | { readonly kind: 'text' }
  | { readonly kind: 'number'; readonly format?: (value: string) => string }
  | { readonly kind: 'date' }
  | {
      readonly kind: 'options'
      readonly multiple: boolean
      readonly options: readonly OptionChoice[]
    }
  | {
      readonly kind: 'people'
      readonly multiple: boolean
      readonly people: PeopleSource
    }

type PeopleSource = {
  readonly search: (
    query: string,
    signal: SearchSignal,
  ) => Promise<readonly PersonChoice[]>
  readonly find: (id: string) => PersonChoice | undefined // undefined: not loaded yet
}

type FilterCondition = { readonly id: string; readonly fieldId: string } & (
  | { readonly operator: 'empty' | 'notEmpty' }
  | {
      readonly operator: 'contains' | 'notContains' | 'is' | 'isNot'
      readonly text: string
    }
  | {
      readonly operator: 'eq' | 'ne' | 'lt' | 'lte' | 'gt' | 'gte'
      readonly number: string
    }
  | {
      readonly operator: 'anyOf' | 'noneOf' | 'allOf'
      readonly values: readonly FilterValue[]
    }
  | { readonly operator: 'on' | 'before' | 'after'; readonly day: FilterDay }
  | {
      readonly operator: 'between'
      readonly start: CalendarDate
      readonly end: CalendarDate
    }
  | { readonly operator: 'within'; readonly period: FilterPeriod }
)

type FilterValue =
  { readonly kind: 'id'; readonly id: string } | { readonly kind: 'me' }
type FilterDay =
  | { readonly kind: 'date'; readonly date: CalendarDate }
  | { readonly kind: 'today' }
type FilterPeriod =
  | {
      readonly kind: 'calendar'
      readonly unit: 'week' | 'month'
      readonly offset: -1 | 0 | 1
    }
  | { readonly kind: 'last' | 'next'; readonly days: number } // 1 to 999, both include today

type FilterGroup = {
  readonly id: string
  readonly match: 'all' | 'any'
  readonly conditions: readonly FilterCondition[]
}
type ViewFilter = {
  readonly match: 'all' | 'any'
  readonly items: readonly (FilterCondition | FilterGroup)[]
}
type ViewSort = {
  readonly fieldId: string
  readonly direction: 'ascending' | 'descending'
}
type ViewQuery = {
  readonly text: string
  readonly filter: ViewFilter
  readonly sort: readonly ViewSort[] // up to 3, the first one decides first
  readonly group: readonly string[] // field ids, up to 3 levels
}
```

Member ids never start with `@`. The people picker reserves `@me` for "Me".
Keep `people.search` stable for one source because replacing the function cancels the request, clears its matches and searches the new source with the same query.

A `ViewQuery` is plain JSON for the editor. The project stores criteria in the vocabulary of the records API. Panel row and group IDs only keep focus and edits attached to the right row.

| Field   | Operators, the first is the default                                                   |
| ------- | ------------------------------------------------------------------------------------- |
| text    | contains, does not contain, is, is not, is empty, is not empty                        |
| number  | =, ≠, <, ≤, >, ≥, is empty, is not empty                                              |
| date    | is, is before, is after, is between, is within, is empty, is not empty                |
| options | is any of, is none of, contains all of (only with `multiple`), is empty, is not empty |
| people  | the same as options, with "Me" as the first choice                                    |

- The filter edits a plain decimal string. The optional field formatter supplies the label of a completed condition. A number that the JSON request would round stays in the editor with an error.
- "Today", "this week" and "Me" are stored as such, and the server resolves them for the person who looks. A saved view therefore stays right tomorrow and for a colleague. The week starts as the organization's calendar says.
- "is not", "≠", "is none of" and "does not contain" also match items whose value is empty. Excluding "Done" must not hide items without a status.
- Changing the operator keeps the value when it still fits. Changing the field clears it, unless the new field has the same kind and the value is text, a number or a date.
- Pure functions add, replace, remove and count conditions, tell whether one is complete, and turn a draft into the filter for the caller: unfinished conditions and then empty groups are left out.

## Saved project lists

The [project list](work-items.md#the-list-of-a-project) owns its saved state. `records/view.ts` opens a view into the query, the layout, its calendar fields and the available quick filters. It uses the same translation in `records/question.ts` for saving and for querying. The toolbar does not own a copy of the server settings. Reset reads the last accepted version. Changing the IDs of editor rows or the spelling of an equivalent number leaves a view clean.

- **Opening a view** sends its ID. A saved search, filter and order apply once, including criteria the server kept private. The address can also select named quick filters. Every selected filter must match. The selections stay personal and never become saved criteria.
- **Editing a filter or search** replaces it in the preview. The server intersects extra filters with the stored view, so this request leaves out the view ID and supplies the draft criteria and the selected quick filters together. An explicit order can override a saved order directly. The calendar adds its visible dates to the question only.
- **Conditions set elsewhere** appear as a single removable chip when any part of the expression cannot be edited faithfully. Examples include a third level of groups, a predicate on an unsupported property and a bare inequality that excludes empty values. Removing the chip removes that whole condition. Until then a new condition narrows it. Saving retains the original expression or asks the server to keep it. Protected criteria always stay on the server while the chip remains. A copy can only include criteria the page can reproduce.
- **Fixed lists** keep their membership and base criteria on the server. Any additional conditions apply within that list. The page cannot overwrite or copy the fixed selection.
- **Writing** uses the settings revision. A rename or layout change can keep the stored criteria, including their protected parts. Replacing criteria needs the corresponding permission and an explicit request. A refused save keeps the draft for comparison with the new revision.

## The toolbar

```ts
type ViewToolbarProps = {
  readonly label: string
  readonly fields: readonly ViewField[]
  readonly query: ViewQuery
  readonly onQueryChange: (query: ViewQuery) => void
  readonly labels: ViewQueryLabels
  readonly dates: {
    readonly locale: string
    readonly weekStartsOn: 0 | 1
    readonly today: CalendarDate
    readonly calendar: WorkCalendar
    readonly labels: DateRangeLabels
  }
  readonly maxConditions: number // the server's limit, groups included
  readonly busy?: boolean | undefined
  readonly trailing?: ReactNode // the view switcher and view actions
}
```

- **One row,** 44 px high and never wrapped: Filter, Sort, Group, the chips, then the search field and `trailing` at the end.
- **Buttons** are `sm` ghost buttons with an icon. An active one has the `selected` fill and shows its count. Group is there only if a field can be grouped. Filter counts conditions only. Groups still use a place in the limit. Below 720 px of available toolbar width after trailing controls they show only the icon and the count, with a tooltip. Longer labels, as in another language, ask for that earlier: the toolbar measures the labels, the overflow button and a short search field.
- **Search** is a field of 200 px. Below 720 px it is an icon button. A press turns it into the field, which takes the room of the chips until the focus leaves it while it is empty. The text filters by title and key. The X clears it by pointer. `Escape` clears it, and a second `Escape` leaves it.
- **Busy.** While results load, a spinner replaces the icon of the Filter button after 300 ms. Nothing moves and nothing is disabled.
- **Keyboard.** An APG `toolbar` with one tab stop from Filter to the search field. Arrow keys, `Home` and `End` move inside it. Inside the search field they move the caret, and `ArrowLeft` at its start goes back to the control before it. `trailing` is beside the toolbar and keeps its own keys.

### Chips

One chip for each item of the top level, in its order.
Chips, counts and new editors use the latest submitted query even while the parent is still returning an earlier one.

- A condition reads "Status is In progress, In review": the field in `muted-foreground`, the operator and the values in `foreground`. With more than two values, or while a name is not loaded, it reads "Status is any of 4". A group reads "Any of 3 conditions".
- `sm` height on `muted`, at most 240 px wide. A cut text shows in full in a tooltip.
- With `any`, the word "or" stands between the chips.
- **A click opens a popover** with the editor of this one item and a Remove button. Keep the chip's original label and width until the editor closes, even if the condition becomes unfinished. Edits still apply at once.
- **The X removes the item.** It is for the pointer only and not a stop of the arrow keys. `Delete` and `Backspace` on a focused chip do the same. The focus then goes to the next chip, then the previous one, then the Filter button.
- Chips that do not fit become one "+N" button that opens the filter panel. This is settled before the first paint, with the same measuring as the bulk bar.
- An unknown field or value reads "Unknown field" or "Unknown value" in `destructive-text`. Such a condition can be removed but not edited.
- A new chip fades in over `duration-base`. A removed chip goes at once, and the others close up without a transition.

## An empty panel is the field list

One press never opens two popups. While a filter, a sort or a grouping is empty, its popover shows only the list of fields, with the search field on top. There is no row, no grip, no remove button and no foot.

- **Choosing a field** turns the same popover into the panel with that one row. It keeps its start edge and its upper edge, and takes the width of the panel at once. The focus goes on to the next decision: the value of a filter, whose list opens, the direction of a sort, Add for a group.
- **`Escape`** closes the popover with one press and returns the focus to its button. Nothing has changed.
- **Removing the last row** shows the field list again, with the focus in its search field. So an empty panel always looks the same.
- **Adding to a panel that has rows** adds a row and opens its field list, because the person asked for exactly that. Closing the list without a choice removes the row again, and the focus returns to the button that added it.
- The list is the one of `SearchSelect`: the same rows, icons, search, keys and messages. It is a part of its own that both use, and not a copy.

## The filter panel

- **Size.** A popover of 600 px, or as wide as the window allows. Its list scrolls, and its head and foot stay. Below 480 px a condition takes two lines.
- **Match.** With two or more items, a row-sized `Select` at the top offers "Match all conditions" and "Match any condition".
- **Rows.** Each condition is one row: the field (`SearchSelect`), the operator (`Select`), the value and a remove button. The first three columns share space in the ratio 30:29:41. They line up across groups. Every control has a hidden label that names the field it belongs to.
- **Values.**
  - Text and numbers: `Input`. An invalid number is unfinished. Its error appears after the pause or on blur.
  - Options and people: `SearchSelect` with several values.
  - A day: a `Select` with "Today" and "Exact date", and a date trigger beside it for the exact one.
  - Between: a `DateRangePicker` behind one trigger.
  - Within: a `Select` with this, last and next week, this, last and next month, "Last … days" and "Next … days", and a number input beside it for the last two.
- **Groups.** A group is a box on `sunken` with its own match, its rows, Add condition and a remove button.
- **Foot.** Add condition, Add group and, at the end, Clear all. At `maxConditions` both add buttons are disabled and say why.
- **A new condition** opens the field list at once. After the field is chosen, the focus goes to its value, and a list of values opens too. "Status is Done" takes three clicks from an empty filter, and four from any other.
- **Removing** a row moves the focus to the next row, then the previous one, then Add condition.
- **A new row** fades in and rises 4 px over `duration-base`. Reduced motion keeps only the fade. A removed row goes at once.
- **The draft** ignores echoes of earlier edits. It starts over when the caller passes a filter that the panel did not send, for example after a switch to another view.

## Sort and group

- **Sort panel.** A popover of 400 px with up to 3 rows: a grip, the field, the direction and a remove button. The first row decides first. A field can be used once.
- **The direction** is worded for the kind of field: "A → Z", "1 → 9", "Earliest first", or "First to last" for options in their own order.
- **Group panel.** The same with up to 3 levels and without a direction. The order of the groups follows the field.
- **A single group.** A caller whose server counts one field at a time passes `singleGroup`. The panel then holds one field and its remove button.
- **Both panels** start with the field list while they are empty. Only rows with a field reach the caller. At three rows, Add is disabled and the panel explains the limit. An unknown field appears in `destructive-text` and can only be removed.
- **`ReorderList`** in `@aster/ui` holds the rows. Drag the grip, open its move menu, or focus it and use `ArrowUp` and `ArrowDown`. The dragged row follows the pointer, and the others make room with `transition-transform` in `duration-base`. `Escape` cancels a drag. The list scrolls at its edges. A move is announced, such as "Due date, position 1 of 3". Reduced motion moves the rows without a transition.
- **A click on a column header** replaces the whole sort, and the toolbar shows it. The caller wires this.

## Backend requirements

The server must be able to evaluate this model for every field the person may read. Gaps in the current API are backend defects and do not shape this design.

## Stories and tests

- **Story `UI/ViewToolbar` → `WithGrid`:** the toolbar above a real `Grid` with 600 work items. A small server in the story evaluates the whole model, including relative dates, "Me", empty values, sort and three levels of groups, and answers after 400 ms. This story is the reference for how a page wires the parts.
- **Stories `Empty`, `SavedView`, `Panel`, `Narrow`, `Unknown`.** Empty starts with no rules. In SavedView, Switch view clears all three panels. Panel shows each kind of field and a group. Narrow uses a 480 px toolbar. Unknown has missing fields in the filter, sort and grouping, and a missing option. `ReorderList`, `FilterChip` and `SearchField` have their own stories.
- **Unit tests:** every operator's completeness, draft to filter, changing field and operator, counting, the limit, and the evaluator of the story for each operator with empty values.
- **Browser flows** in three engines: build a condition by mouse and by keyboard, edit and remove through a chip, collapse and expand at both widths, groups, typed values with an input method, the draft after an outside change, reordering by drag and by keys, and the focus after every removal.
- **Pictures:** toolbar, empty filter, empty sort, empty group, panel, panel with a group, chip editor, narrow, unknown, sort panel, group panel and the full page with two chips, a sort and one group level, in both themes.
