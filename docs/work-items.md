# Work items

The main page of a work item type, such as requirements or bugs: one query, shown as a table, a Gantt chart, a board or a calendar, with the detail drawer beside it. `@aster/work-items` in `domains/work-items` puts the parts together. The parts have their own contracts: [the grid and the timeline](grid.md), [the board](board.md), [the calendar](calendar.md), [the view toolbar](view-query.md), [the drawer](detail-drawer.md), [the workflow](node-flow.md), [the activity](activity.md) and [the composer](editor.md).

## Decisions

- **One query, four views.** Filter, sort, groups and search stay when a person changes the view. The table and the Gantt chart share one answer.
- **The caller owns the data.** The page knows neither the server nor a cache. It shows what it gets and reports what a person wants.
- **An edit shows at once, a refusal says why.** The caller shows the new value while it saves, and restores the old one when the server refuses.
- **The type decides the fields.** The page knows a title, a key and a status. All other fields come from the definition of the type, and each kind of field has one cell, one editor and one place in the filter. No code names a field.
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

| Part                             | Meaning                                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locale`, `today`, `calendar`    | Language, the current day and the working days                                                                                                                                        |
| `schema`                         | Statuses, [fields](#fields), roles, people and the name of the type. `done` marks the statuses that end an item.                                                                      |
| `view`, `onViewChange`           | The shown view                                                                                                                                                                        |
| `query`, `onQueryChange`, `busy` | The [query of the view](view-query.md), and whether its answer is on the way                                                                                                          |
| `onRetry`                        | Set when some rows are missing or old after a failure. The toolbar offers another try.                                                                                                |
| `rows`                           | The answer for the table and the Gantt chart, in the order of the server                                                                                                              |
| `board`                          | The answer for the board: columns, optional lanes, cards, the targets of a move and the move itself                                                                                   |
| `onChange(changes)`              | Saves fields of one or more items. It resolves to `undefined`, or to the reason when the server refuses. If the server took a part of a large change before, `saved` names that part. |
| `onBulkChange(selection, patch)` | Supplies simulated saves to the standalone work item stories. Project lists use the selection command registry.                                                                       |
| `onCreate(start, opener)`        | Creates an item, on the board with the column and the lane, in the calendar with the day where the person pressed. The focus goes back to `opener`.                                   |
| `days`                           | The items of the days that a person looks at in the calendar. `onRangeChange` tells the caller which days these are.                                                                  |
| `detail`, `onOpen(id)`           | The open item with its workflow, activity, comments and draft. `onOpen(undefined)` closes the drawer.                                                                                 |

Without `board` the page has no board, without `days` no calendar, and without `onCreate` no button for a new item. `schema.abilities` says what the server can do with a field of a query. The toolbar and the headers of the table offer nothing else. An item with `readOnly` opens no editor.

An owner that `schema.people.find` does not know shows as an unknown value, not as nobody. In a group of the board, `blank` marks the items without a value.

`rows.position(index)` is the number that stands before a row. It counts items, not the rows of groups.

The package also exports the hooks that turn the message catalog into the labels of other parts: `useViewLabels`, `useReorderLabels`, `usePickerLabels`, `useComposerLabels` and `useDateLabels`.

## Exporting a list

Choose **Export** beside **New** or in the actions of a selection. The list sends its search, filters and order, including saved views and quick filters, without a page or a column projection. Export from the list menu uses the answered query. Export from the selection bar sends the fixed set of up to 5,000 IDs, including any changes to the selection.

Excel is the first choice. CSV is also available. Start with the table columns and choose and order up to 84. **Can be imported again** includes field IDs and adds the item code if neither identifier is present.

The signed-in frame keeps watching each submitted job across page changes. While a job runs, the shared query client reads progress every three seconds in the foreground. A notice offers a download when the file is ready. Reopen the dialog for the latest 20 unexpired exports in this project, to cancel a pending job or to download again. Files expire after 24 hours. Each download asks the server to check access again and sign a fresh address.

## Importing items

Open **List actions** and choose **Import items**. For new items, download an Excel or CSV template for the current type. For changes, include exactly one identifier column (`__id` or `__code`). Empty cells keep existing values and imports never change status. Each file can have up to 5,000 rows and 200 columns and must fit within 10 MB.

Review the recognized columns, correct the field assignments or ignore columns, then choose **Check**. The server reports which rows can be imported and which need attention. Download the rows with problems to correct them. Changing the file or mode starts another session. Changing a mapping invalidates the preview. If a preview expires, review the new counts and confirm again.

One import can run per project and three per organization. Closing the dialog during an import leaves it running across pages. The frame reports completion and refreshes lists. Canceling stops the remaining rows and keeps items already created or changed.

## Fields

A formatted number uses the same decimal formatter here, in tables, on board cards, in filter summaries and in the project preview. Grouping and rounding affect the display. Percentage style shows a ratio such as 0.125 as 12.5%. The separate percentage field keeps its 0 to 100 scale. Formula decimals stay strings through rounding, including carries into the integer part. Editors and clipboard values keep the plain decimal. Totals and chart scales keep their own rules.

`schema.fields` holds the fields of the type in the order in which the page shows them. An item keeps its values by field ID in `values`. An empty field has no value there. The IDs `title`, `status` and `key` belong to the page.

| Kind (`type.kind`)                   | Value                       | In the table                     | In the filter                        |
| ------------------------------------ | --------------------------- | -------------------------------- | ------------------------------------ |
| `text`: `line`, `paragraphs`, `link` | `text`                      | Text. `paragraphs` has no column | Text                                 |
| `text`: `formatted`                  | `text`, Markdown            | No column                        | Text                                 |
| `number`: plain, `hours`, `percent`  | `text`, an exact decimal    | Number at the end of the cell    | Number                               |
| `options`, one or several            | `ids`                       | Tags                             | Options                              |
| `person`, one or several             | `ids`                       | Person or group of avatars       | People                               |
| `date`                               | `dates` with only a `start` | Date                             | Date                                 |
| `dateRange`                          | `dates`                     | Both dates                       | Two fields: `<id>.start`, `<id>.end` |
| `flag`                               | `flag`                      | Yes or no                        | Options `on` and `off`               |
| `tags`                               | `ids`, the words themselves | Tags, read only                  | None                                 |
| `files`                              | `ids`, in their order       | How many there are               | None                                 |

- **`required`** takes the way to empty a field from its editor. **`readOnly`** takes the editor itself: the server computes the value, or this person may not change it.
- **Fields depend on each other.** A project can show, close or require a field because of the value of another one. `record/conditions.ts` works that out from the values that the item would have after the change, so the form answers while a person writes. A hidden field has no value for the others, and nobody has to fill it in. A change to a field that closed meanwhile does not count: `settleEdits` in `values.ts` drops it before anything is sent. The server decides in the end. When somebody else closed the field first, the page says that another field keeps this one from being changed.
- **A formatted text** has a section of its own below the fields, over the whole width and with the name of the field as its title. Its headings belong to the outline of the page. [The editor](editor.md#text-of-a-field) opens in its place. The new text shows at once, and a refused one stays there with the reason and "Discard", "Edit" and "Try again". The text of an open editor stays when the person looks at another tab. When somebody else has changed the same text since it was opened, saving says so first, and only "Try again" replaces it. When the field becomes read-only, the page keeps the draft and shows the saved text until editing is allowed again.
- **Tags** are any words. The editor adds what somebody types, and takes a tag away. The server allows 50 tags of up to 64 signs. Upper and lower case are not the same.
- **Files** have a section below the fields, like a formatted text. [Files](#files) says how they get there.
- **`roles`** names the fields that the page uses for more than showing them. `owner` stands on a card, on a bar and in the workflow, and allows "Assign to me". `schedule`, a `dateRange`, gives the bars and the due date. `estimate` stands beside a bar, and `priority` in the corner of a card. A type can do without each of them. Without a schedule the page offers no Gantt chart.
- **`card`** lists the other fields that a card shows.
- A change names only the fields that change, in `patch.values`. `undefined` clears one.
- The caller leaves out a field of a kind that this list does not have.

## Files

A comment, a reply and a field with files take them in the same way. The parts of this path know nothing about each other:

| Part                                                              | Its work                                                                                          |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `packages/transport`: `send-file.ts`                              | Sends one file: starts the upload, sends its parts to the storage, checks them and finishes it    |
| `packages/platform`: `createUploads`                              | The files of each place in their order, two at a time, with progress, another try and taking back |
| `packages/ui`: `FileList`, `FileSection`, `FileField`, `FileDrop` | Shows files and takes them from the chooser or from a drop. It sends nothing                      |
| `packages/ui`: `FileViewer`                                       | Shows one file over the page, from an address that it is given                                    |
| `domains/work-items/src/files/`                                   | Puts these together for an item. `FilesScope` gives the item to the fields inside of it           |

- **Files go straight to the storage**, in parts, at addresses that the server signs. A part that fails is sent again, and only that part.
- **A field of an item** takes a file as soon as it is uploaded. The change says "one file more" or "one file less", and is worked out from the newest values of the item. So a file that somebody else added at the same time stays. A file that the server has but the field refused shows the reason, and another try does not upload it again. The last file of a required field cannot be removed.
- **A form** sends its files with everything else. Until they are all there it says so and cannot be sent. What a person chose stays while the dialog is closed.
- **A comment** can have up to 10 files and a field up to 20. The page says so before it sends one too many.
- **Leaving the page** ends what is on its way. The server throws away files that nothing uses.
- **A press on a file** opens it in the page when it is a picture or a PDF, and downloads it otherwise. `viewOf` in `looks.ts` lists the types, which are the ones that the server lets a browser show. SVG and HTML are not among them, because they can run code. The server gives an address that is good for a minute, so each look asks for a new one. The arrow keys go to the other files of the same field or comment.

## Views

The files in `domains/work-items/src/views/` are the only ones in the domain that may import `@aster/grid`, `@aster/timeline`, `@aster/board` and `@aster/calendar`. Other files use only their types. `view-looks.ts` names each view, says which items it fits and loads it with `import()`, and `people/chart-part.ts` the chart of the people. The architecture check refuses a static import of a file in `views/` from outside of it. `PartLoader` shows a spinner meanwhile. When loading fails, it says so in place of the view and offers to try again. A view that was shown before is there at once.

- **Table:** title, status, the fields of the type and the key. The title stays at the start while the table scrolls.
- **Gantt chart:** the table with title, status, owner and schedule beside the bars. The first view shows today. Another scale goes on around the same days. An item without dates keeps its row and has no bar. A person who may change the schedule draws its first bar there, or presses the day of the start and chooses the end. An item with only one date has a bar of one day. An item that ends before it starts has no bar. A press on a bar opens the item in the drawer, as its title does in the table. A person can choose the dates that the chart shows, move them step by step, zoom from days to years, and color the bars by status or by a field with single options. The card of a bar then names the field and its value, so the color never stands alone.
- **Board:** cards with key, title, priority, the fields of `card`, owner and due date. In the list of a project these are the first four fields that hold people, choices or dates. The field of the columns is left out. A yes shows the name of its field, a no shows nothing. A due date in the past says by how many days, unless the item is done.
- **Calendar:** the items on the days of a month or a week. See [the calendar](calendar.md). The page offers it for a type with a schedule when the caller passes `days`. An item with only one date stands on that day. An item without dates is not here. A new item starts on the day where a person asked for it. The dots show the status, or the field that a person chose for the color.

The Gantt chart and the calendar read and save dates through `views/schedule.ts`. Both take their scale and color from `display`, which the caller owns and a saved view keeps. `view-display.ts` says what a color stands for. The dates of the chart and the day of the calendar stay in `view-preferences.ts` until the page closes. The layout registry lives in `view-looks.ts`.

## Changing a selection

In a project list, select rows or cards to show the action bar. It gives priority to **Edit fields**, **Mark done** and **Assign to me** when available. **More** holds the other actions and the ones that no longer fit. The list registry in `records/registry.ts` loads the dialogs. Each entry in `bulk/registry.ts` specifies the label, icon, group and when an action applies. The English and Chinese messages load with the feature.

**Mark done** and **Assign to me** start with one click. Their registry entries load a preparation function with the corresponding editor. The selection bar names the action while it runs. The server previews only the rows that need a change. If every requested change is allowed and there is nothing to decide, the same review code applies that preview immediately. A notice gives the number changed. The list takes focus again and any newer selection stays intact.

A refusal opens the existing preview. A conflict shows the latest rows and requires a fresh review before another write. A form, a choice between finished statuses, different destinations across workflows or a required conclusion opens the workflow step. A transition that also archives an item and a change that needs a background job wait for confirmation. Leaving the page before the preview returns cancels the action.

**Select all** sends the answered query and quick filters to `selectRecords`. The selection keeps those item IDs and revisions. A later match stays out. The list can retrieve more windows to show the items, their names and rights. The same card in two groups counts once. A changed revision requires checking the selection again. A selection of all rows ends on a query change. Leaving a view ends its selection.

- **Edit fields** adds fields one at a time. Enter a replacement or choose **Clear field** for an optional field. An empty editor cannot erase a field. Changing the dates of a task preserves its estimate and changing its estimate preserves its dates. **Assign to me** replaces the assignee list with the current person. An item already assigned solely to that person stays unchanged. The API has no incremental add or remove operation on a list of values, no sprint assignment and only clearing for attachments.
- **Change status** and **Act on nodes** show common choices by type and workflow, the current status and any forms or reasons required. A list currently queries one type. Pinned versions can differ within that type. **Mark done** leaves completed items alone and uses the same workflow forms when a decision is needed. A confirmation that ends a node shows the message of that node first, as on the item. A node submission confirms admission only. Gates and completion are decided later by the workflow.
- **Archive items** and **Move items to the recycle bin** show dependency refusals and the order the server will use. Moving items to the bin needs a second confirmation with the count. The [archive and recycle bin](app-shell.md#project-archive-and-recycle-bin) also support selections. Undo appears only if every changed item has a returned revision and the server permits the whole reverse action.

### Review and progress

For up to 500 edits or 50 transitions, node actions or lifecycle changes, the server reviews the exact revisions of the submitted items. **Edit fields**, **Change status**, node actions and lifecycle changes always show the review. One refusal blocks the entire write. Return to the form to keep the values and check current items. Apply uses the reviewed hash and a key for that request. A conflict needs another review and confirmation. Lists and open items refresh through change events and query invalidation.

Up to 5,000 items can share one background edit, transition, archive or deletion. Review shows how many actions will be submitted and which items are left out. The server checks and commits items individually. It provides no preview hash or idempotency key for starting a job. If the response is lost, check **List actions → Bulk changes** before starting again. Changes that need different payloads per item, node actions, restore and recovery are limited to direct requests. The page never splits them into a sequence of writes.

Progress stays in the frame across navigation. Returning to a project list or archive discovers running jobs again. **Cancel bulk change** leaves saved changes in place. **View results** shows counts and the disclosed refusals. Follow a link or choose **Select refused items** to work with that set. A refusal has no title in the response. The list supplies known names and other links are numbered. The server reports changed totals without a list of changed IDs.

## Saving

- **Cells and fields** show that they are saving until the answer is there. A refused one shows the old value and the reason until the next save of the same field, in the views and in the drawer. A toast says it too, so nobody misses a refusal after closing the drawer or changing the view. A request that fails without an answer counts as refused.
- **Undo and redo** work in the table and in the table beside the Gantt chart, for cells that the server accepted. An undo is a save like any other. Nothing happens while one of its cells or another step still waits, and a refused step can be tried again. The history lasts as long as the view is shown.
- **Dates in the Gantt chart and the calendar** are saved when a person drops the bar, draws the first one or picks the dates. They are the field with the role `schedule`.
- **Moving a card** goes through `board.onMove`, which settles as accepted or refused.
- **Bulk changes** end with a toast. After a refusal the selection stays, so the person can try again.

## The drawer

It stands beside every view and shows the title, the type and status, the [workflow](node-flow.md), and the tabs Details, Activity and Comments. The composer stays at the bottom on every tab.

- Every field opens its editor with a press or `Enter`. Text fields use `TextEdit`: `Enter` saves, in the description `Ctrl+Enter` or `⌘+Enter`, leaving the field saves a valid text too, and `Escape` keeps the old text.
- Status and short fields stand in two columns, the others below them, each in the order of the type.
- A link opens in a new tab, and a pencil beside it opens the editor. The editor takes only `http` and `https`.
- Hours go up to 8760, a year, with at most two digits after the point, a percentage goes from 0 to 100 with at most two digits after the point, and a plain number has at most 15 digits in total, including up to six after the point. An empty text clears a field that is not required. A title is never empty.
- Opening the item that is already shown moves the focus into the drawer. Closing gives the focus back to the view.
- A person can correct their own comments. The new text shows at once. A refused one keeps its place with the reason, and offers "Discard", "Edit" and "Try again". The draft of a new comment stays with its item in the caller.

## The page of one item

`RecordPage` shows one item at an address of its own, `/s/<space>/p/<project>/r/<item>`. It has the title, the fields and the comments of the drawer, reads them from the public API and saves each change there. `record/definition.ts` turns the answer of the server into the schema and the values above, and a change back into a request.

- **The type decides here too.** The fields are those of the detail form, in its order. A computed field is read only. A type of tasks adds the owners, the schedule and the estimate. The server counts an estimate in minutes, and the page shows hours.
- **Option and status tags** use the color sent by the server from the [option palette](design-system.md#3-option-colors). Without a color, options stay gray and statuses use the color of their category. The current status uses the color on the item. The detail page looks up other statuses in the published schema of its named workflow so that a status with the same ID in a different workflow cannot supply its color.
- **The project arranges the fields** in tabs with groups. Its first tab takes the place of "Details" and has the status above its groups, with all fields that have no place in the layout, such as the roles. The other tabs follow. `layout.ts` leaves out what this person cannot see, and groups and tabs that are then empty. The views of related items that a tab can have are not there yet.
- **Members** keep their project identity in pickers and mentions. An agent gets the agent avatar and follows the editor’s agent mention rules.
- **Roles** are fields that hold people, one for each role that the item has. Everybody sees them, and only an administrator of the project changes them. The server replaces the people of all roles at once. A change keeps every other assignment, including empty lists and roles without a field in the form. `record/roles.ts` holds this.
- **Status** offers the current one and those that the workflow allows next. If the step asks for fields, a dialog shows them with the values that the item has. The status changes together with them. Only what a person changed there is sent. If somebody else moves the item in the meantime, the dialog says so and sends nothing. If somebody else changed a text that this person changed too, it says so first, and the next press replaces it. A field without a kind here is left out, and the server says so if it needs it. An item with nodes moves through its nodes, so nobody picks its status.
- **One save after the other.** Each save needs the revision that the one before it left. A new value shows at once, also while it waits for its turn.
- **Somebody else was faster:** the server refuses the save, the page shows the new state of the item and says so. It never sends the change again by itself, because the person decided over an older value.
- **Comments** stand in the order of time. The newest page loads first, and a button brings the earlier ones. A comment that is on its way, or that the server refused, stands at the end of the list. A refused one offers "Try again" and "Discard". Another try has the key of the first one, so the comment is never there twice.
- **Replies**: the newest three come with their comment. All of them load when somebody opens the thread, and only then. The draft of an answer and the open threads belong to the item, so both tabs share them. A deleted comment keeps its place while it has replies. A reaction shows at once. The last press on it counts, and a refused one goes back with a message. The server says for each comment whether this person may correct or delete it. The answer to a change does not, so the list is read again.
- **Activity** puts what happened among the comments, in the order of time. An event names the field with its old and new value. Of a formatted text it gives only the name. A field that is gone from the type, or a value that the page cannot show, leaves only the name or "changed the item". Both lists come in pages, and the feed reaches back only as far as both were read, so nothing is missing between two entries. An event with values of its own, such as the end of a node, opens to show them.
- **A viewer of the project** sees no editors and no composer.
- **An item that is missing or hidden** leads to "Work item not available". **An archived item** opens like any other, but nothing in it can be changed and nobody can comment. A notice says since when it is archived. Restore appears only when the form grants `unarchive`, and the item stays where it is.

## Actions on the whole item

The drawer and the page share `RecordActions`. Follow changes the star and count immediately. The server leaves the item revision alone. A refusal restores the last count and explains why. Press the count to page through followers. On a narrow drawer the star keeps its accessible name while its label is hidden.

The registry in `record/lifecycle.ts` orders the More menu, binds each command to its request and names the action that ends each state. Everyone can copy the link to the item page. A registry entry can load its own dialog on demand. The latest detail form grants Change type and the other changes through `lifecycleActions`.

- **Freeze** takes an optional note. **Terminate** also asks for a reason if the published type has any enabled reasons. The reason stays on an old item after it is disabled. Termination leaves the item out of completed work. Resume returns it to its previous step.
- **Archive** closes the drawer or returns to the project and refreshes the underlying list. A workflow step that archives the item does the same. Undo uses the revision returned by the write. A stale revision asks for a fresh decision.
- **Move to recycle bin** needs confirmation and leaves the item in the same way. Deletion returns no revision. The app asks for the newest 100 entries of the permission-filtered project bin once. Only a matching entry supplies the revision for Undo. [The project archive and recycle bin](app-shell.md#project-archive-and-recycle-bin) also offer restoration.

The header and the body queue writes together. Each command checks the current grant and uses the revision left by the preceding save. The item and its history are read again after a change. A conflict ends that sequence, shows the new state and leaves the next decision to the person. The activity feed describes archiving, unarchiving, deletion, recovery, termination, resumption, freezing and unfreezing. Its renderer and the action dialogs load when opened.

Frozen and terminated items have read-only fields, formatted text, workflow, links and work time. Each state has a bar above the title with its time, available details and the permitted action to end it. Editors can still comment and members with read access can still follow. In the project list a small sign beside the status says frozen or terminated. The status itself always shows. My work relies on the server to remove finished and terminated items.

### Changes by others

An open list, board, chart, calendar or item follows what others change. `useLive` in `domains/work-items/src/live` joins the one watch of the project, whoever else shows something of it. The watch asks for the changes every five seconds, waits longer after a failure, and asks nothing while nobody sees the page.

- **Each page decides.** It names the items that it shows and gets the news. A list reads again when a row has another revision, went away, or when an item that it does not show has changed. Its own saves have their revision already, so they cause no second reading.
- **An item reads what is around it too.** Every answer named `[what, projectId, recordId]` belongs to the item: comments, history, links, nodes, files. A new tab follows the changes when its answer has such a name.
- **Nothing moves under an editor.** While the title or a field is open, the item stays as the person found it. The save then carries that revision, and the server refuses it when somebody else was faster. The table keeps an open cell by itself, and a draft of a comment does not belong to the item.
- The server can forget where the page was. The watch then starts again and everything counts as old, once.

### Copy item and Change type

- **Copy item** uses the same creation rights as New, including on archived, frozen and ended items. The title starts with the original title. The detail has no subtask count, so the checkbox is always available. Copy accepts no revision. A retry uses the same key for the same input. The notice names fields the server could not copy fully and opens the new item.
- **Change type** previews another active project type. The server decides which values and links survive. A person can map lost values to free fields of the same kind and supply missing values in the target form. Only the reviewed input, including its revision, can go with the returned hash. A stale preview or revision requires another review. Success reloads the item and its form, history, links and nodes. Both commands refresh the list that opened the drawer.

### Move to another project

The More menu offers **Move to another project** with the right to archive the item. Search the projects across spaces and choose a different one. The server checks creation rights and looks for a type with the same key. If none matches, choose a published type.

The preview names the values that carry over and those that would be lost. As in Change type, a lost value can go to a free field of the same kind. An unmatched option can go to another option in its target field. Only a mapping can supply a missing required value. The preview also reports members outside the target project and what stays behind. **Take comments along** starts on. Up to 1,000 comments can travel, including the roots needed by replies. Files and reactions stay with the original.

Confirming sends the reviewed choices, hash and item revision. A stale preview requires another review. The server creates an item with its own code and permanently ends the original in one step. Both project lists refresh and the new page opens. When both items are readable, **Moved from** links back to the original and **Moved to** replaces Resume there.

## Saved views

The list reads `listSavedViews` alongside project metadata. For a saved address it also reads `getSavedView` for the current revision and permissions. The bar starts with All, then shared and personal lists of this type. A fixed list opens with its original membership and read-only settings. Views for other types or modes, business lines and views without query rights stay out of the bar. A module uses its readable default on entry. See [list addresses](app-shell.md).

- **Opening a view.** `records/view.ts` maps the saved criteria, sort, quick filters and layout to the editable page state and back. `records/view-criteria.ts` reads the conditions of the server into rows of the panel and answers nothing for those that the panel cannot show exactly. The initial record query carries `viewId`. The server applies its stored criteria, including conditions the reader cannot see. Active `quickFilterIds` are personal and intersect with the view and with each other. Switching them updates the link without changing the saved definition.
- **Editing locally.** A filter or search passed alongside `viewId` can only narrow the result. To remove or broaden a readable condition the page omits `viewId`, sends the replacement criteria, retains the applicable ordering and intersects active quick filters explicitly. A sort alone can override the order on the attached view. A fixed list always stays attached.
- **Conditions set elsewhere.** An unrepresentable filter remains one removable chip. Readable conditions survive other edits in their original form. Protected criteria stay on the server while the chip remains, so additional conditions can only narrow them. Removing the chip explicitly starts a replacement. The page never copies undisclosed criteria or silently replaces them with an empty predicate.
- **Saving.** Members can create personal views and project administrators can create shared ones. New view starts from All. Copy takes the published state. Save as includes local edits. A shared update asks for confirmation. The settings write uses the opaque revision, respects `canEdit` and requests `replaceCriteria` only when allowed and needed. Other settings leave protected criteria untouched. Another grouping, a first schedule and a removed color need a replacement, because the server otherwise keeps the old one or refuses. Saving a stale editable view cleans references to missing fields. A view keeps its grouping, the date fields of the calendar, the scale and the color. A board also keeps its lanes and limits. Changing them needs a replacement, and an empty `board` takes them away. The dates that the chart shows belong to the moment and are not saved. The contract has no scale of two months or half a year. The page says so and leaves the saved scale alone. A setting that this page cannot show, such as a color by type, goes back as it came.
- **Quick filters.** Editors can move the current filter into a named optional filter and rename or remove definitions. Done changes the draft. Save publishes it. A removed quick filter in an old link is called out and can be cleared.
- **Concurrent changes.** A draft belongs to its starting revision. After a refusal the page reads the latest settings and keeps the draft until the person opens the new version or saves a separate view. A failed refresh leaves the draft intact. Successful writes refresh the project list and the open view. Deletion requires `canDelete`, confirmation and the lifecycle revision. A module default must be replaced first.

## The list of a project

`RecordListPage` shows the items of one type at `/s/<space>/p/<project>/m/<module>`. The page of a project leads there. `ItemViews` holds the views, the toolbar and the tabs, for this page and for the stories. `records/use-list.ts` is the source of its rows.

- **The answer comes in windows** of 100 items. The table asks for the windows around what a person sees, so the far end opens without what lies between. `useWindows` in `packages/platform` keeps up to 20 windows or the whole visible range if it is larger. Only windows in view refresh. The calendar includes every window of the visible period and keeps earlier results if a later window needs a retry.
- **A new question** leaves the old rows on the screen until its first window is here. Then the table starts at the top.
- **The query goes to the server.** `records/question.ts` sends built-in properties for the title, item number, status, task owners, dates and estimate. The two dates of a custom range use the same field ID with different parts. Relative periods follow the space's calendar. An item without a value differs from every value, so "is not" also finds the empty ones. A condition on a removed field drops out. The server orders the result by up to three keys.
- **The item supplies its status.** The table, Gantt bars and calendar use the name and category from the item's pinned workflow. Status and option colors use the same palette as the page of one item.
- **Choice fields** keep the names and colors of values that can no longer be chosen. The editor only offers enabled leaves with enabled ancestors for new selections. Filters can still refer to a parent or a retired value.
- **Dates and hours.** A task carries its own schedule. Other scheduled types name a date range and an estimate field. A change to a task's dates keeps its estimate, and a change to its hours keeps both dates, including when only one date is set. The calendar asks for windows that overlap the visible days, in the order of the current query.
- **The server decides what can be changed.** Each window asks `records:capabilities` for its rows. An ordinary edit needs `update` and a custom field also needs its ID in `writableFieldIds`. Frozen and terminated items stay read-only. A transition needs `transition` and an allowed target from `batch-transition:targets`, which the page requests for up to 50 items at a time. A cell cannot choose a step that asks for values or archives the item. A move on the board can.
- **Cells save one after the other** with the revision of the row. Plain edits appear while saving. After a save or refusal the page reads the visible windows, rights and targets again. A refusal shows the reason and leaves the latest server value in place. A text with several lines is only read here, because a cell has one line.
- **One question, one grouping.** `records/groups.ts` turns the counts of `records:group` into groups for the table and columns for the board. The choices of the project come first, in their order. A status, a value or a person that is no longer offered keeps a group while items use it, and takes no more of them. The empty group is there for a field that can be empty. A table and a board have one field for their groups. Only a board by status can add lanes.
- **Every group has windows of its own.** `useWindows` takes the groups as sections. The table and the board only say which part of a group is on the screen, so a page costs one request for the counts and one for each visible window of a group. The headings of the table come from the counts alone. The board has its columns before their cards.
- **Lanes and limits.** "Board settings" stands in the toolbar of a board with columns by status. It divides the board into lanes by assignee or by a single-choice field without levels, and sets how many items fit into each column. One request counts the columns, the lanes and their cells. Each cell with items is a section with windows of 30. An option keeps its lane while it is empty. People get one only while they have items, because a project can have hundreds. A card can change its column and its lane in one request. Several cards change one of the two at a time, because the server has no batch for both. A limit warns and never keeps anybody from moving an item.
- **Moves.** `records/move.ts` decides what a move means: another status, another value, one of several people or tags, or only another place. Up to 50 items move at once. An item with workflow nodes does not change its status here. A step that needs values shows its form, and a move that archives asks first. Cancelling either one returns the cards. The page loads both dialogs when a move first asks for one.
- **The order by hand** belongs to the project. Without a sort, a person drags a row or a card between two others or moves it from the keyboard. `records:rank` takes the neighbors with their revisions and refuses the move if they changed. A change of status saves its place in the same request. Another field saves its value and leaves the place to the server.
- **Several items change together.** Selection actions require the batch rights of the selected rows. The list checks the whole change before sending anything. An edit batch holds up to 500 items with their own IDs, revisions and changes. A separate transition batch holds up to 50 and requires permission to move each item in a batch. The server previews each request. Apply sends those same items with the preview hash and an idempotency key. A refusal changes none of that request's rows. Earlier accepted batches stay, and only the refused cells show the reason.
- **The item in the drawer** stands in the address as `?record=<item>`. If the list does not have its window yet, it asks for the place of the item and goes there. Going back closes the drawer, and closing it goes back. If the address was opened directly, closing stays on the list.
- **When the first answer fails,** a message stands in place of the rows and offers another try. Later the rows stay, and the toolbar offers the try.
- **A viewer** sees no editors and no write actions for a selection. The same is true for a single item that the person may not change.
- **When somebody changes the types of the project,** the next answer has a newer version of them, and the page reads the project again.

## The nodes of an item

An item whose workflow has nodes shows them above its tabs, with a card of the selected one. `@aster/work-items/nodes` loads only for such an item. `apps/web/src/record-parts.tsx` puts it there through `flowOf`. When it does not load, the item stays and its place offers another try.

- **The selected node** is the one where it is this person's turn, then one that goes on. A choice of the person stays until the server moved that node.
- **Complete node** asks for the conclusion, comment and fields the project requires. Only the confirmation that can finish the node carries the form. If there are no questions or message, the button acts at once.
- **A message before completion** appears at the top of the dialog on the item page and in the drawer. Screen readers announce it as the dialog description. If the message is the only thing to show, choose **Complete node** or **Cancel**. The message also appears when choosing **Complete for the owners…**. Earlier votes and **Send back…** skip it.
- **The server takes an action first and carries it out later.** The flow is read again every 1.5 seconds until the node moved. After twelve readings, with or without an answer, the card says that the server is still working, and the person can act again. Several nodes can be on their way at the same time. A confirmation of another owner does not count as one's own.
- **The same action keeps its key** only as long as nobody knows whether the server has it. After any other answer the next attempt is a new action.
- **While a dialog is open** the node can move on, or the right to act can go. The dialog then sends nothing and says so.
- **Sending back** names a node and a reason. The card of that node shows the reason until it ends again.
- **A field that nobody can enter here yet** stops the dialog and is named, instead of a refusal later.

## Links between items

The tab "Links" of an item shows the items of the same project that belong to it. `@aster/work-items/links` loads when somebody opens the tab, on the page and in the drawer. `apps/web/src/record-parts.tsx` puts it there through `tabsOf`, so the item itself does not know it. When it does not load, the page stays and the tab offers another try.

- **The project defines the relations.** A relation has a name for each side. The tab has one list for each side that has items, such as "Blocks" and "Blocked by". A relation with one name for both sides has one list. A list that lost its last item stays until the tab is closed.
- **Adding** asks for the relation, if there is more than one, and searches the other type by title or item code. It takes several items and sends them one after the other. When one is refused, those before are in, and the form keeps the others with the reason. Before a search, the list shows what was chosen, so a person can take out the one that was refused. Only the text tells the server what to look for, so the list is empty until a person writes something.
- **Removing** needs no question, because the message about it can undo it. A refusal stands in the row.
- **The server decides** who may change a link and how many there can be. The reason names the rule, such as a relation that only project administrators change.
- Every change reads the item again, because its computed fields can depend on its links.
- **A viewer** sees the links without buttons.

## Development work

The tab "Development" shows the pull requests, branches and commits of an item, each group with the last updated one first. A name leads to the code host in a new tab. A pull request says whether it is open, a draft, merged or closed.

- **Where they come from.** A code host or a script sends them to the server with the code of the item. A person can also add one. The address tells its kind and suggests a title, for the usual ways in which code hosts write addresses. `readAddress` in `development/address.ts` lists them. The app never opens the address.
- **One address is one link in the project.** Adding it again changes its title and state on every item that has it.
- **Removing** needs no question, because the message about it can undo it.

## Work time

The tab "Work time" shows what a person logged on the item: the day, the duration and a description of up to three lines that can be opened. It stands beside the links on the page and in the drawer. A type that keeps no work time, or only that of its nodes, has no such tab.

- **Totals.** The page adds up the own entries once all of them are there. For a type with a `teamWorkTime` rule, the server gives the own total and that of the team. A person who may not see the team's total gets the own one, without an error. Both count what was logged on the item itself. An entry of a node stands in the list with a note and is not counted. A saved change goes into the totals at once.
- **Logging.** The dialog starts with today. It takes hours with decimals and sends whole minutes, at most one day. The refusal of a full day stands below the hours. Trying again with the same content uses the same `Idempotency-Key`, so nothing is logged twice.
- **Changing.** Changes of one person go one after the other. When an entry has another revision by now, the list is read again, the dialog keeps what the person wrote, and the next try goes to the new revision. When the entry is not in the list any more, the dialog says to open it again. When the right to log went in the meantime, the page is read again after the dialog closed, so nothing that a person wrote disappears.
- **Voiding** asks first, because it cannot be undone.
- **A viewer** of the project sees the own entries without the actions.

## A new item

`NewItemDialog` asks for a new item on the page of a project and in its lists, with "New item" at the top. A list offers only its own type. The app loads the dialog as `apps/web/src/create.tsx` after the page is there. A viewer has no button, and neither has a project without a type that has a visible module, because nobody would find the item later.

- **The title comes first.** A person can start to write while the fields of the type load. Another type changes the fields and keeps the title, and values of the fields that both have. A message about the other type goes away.
- **The project defines the fields** in the form for creating, in its order, with the values that it suggests. A field can be required because of what another one holds, such as a reason for an urgent item. That changes while a person writes. The value of a field that nobody can change here comes from the project. A column of the board gives its own value, also to a draft that was started in another one.
- **A field that another one closes** shows the value that the project suggests, without a control. What a person wrote there before comes back when the field opens again, and is not sent while it is closed.
- **Workflow selection** runs on the server after defaults. The request carries the form revision and leaves the workflow open. When a rule depends on a business line, the form uses the project directory or the choices and default from the creation policy. A hidden policy stays hidden. Clearing a suggested line explicitly skips the default. An assignment carries the directory revision. If the directory changes, the form keeps the previous choice by name and asks for another if it disappeared.
- **Only what differs from the suggestions is sent.** The project fills in the rest. A suggested value that a person cleared is sent as empty.
- **What nobody can enter here** is left out. If the project requires such a field, the dialog names it and cannot be sent.
- **Nothing written is lost.** Closing the dialog keeps the text for the next time, until the item is made. A press outside does not close it. If the fields changed meanwhile, the dialog reads them again and then says so. An option that is gone is no choice any more.
- **There are never two of an item.** Another try after a failure has the key of the first one, as long as the content is the same.
- **Roles** appear for an administrator. A role that only some items have is left out, because it depends on values that are not there yet. If the type needs somebody for a role and the project has no rule that finds them, nobody else can make the item, and the dialog says so.
- **Several in a row.** With "Create another" the dialog stays. The next item has the type and the values of the last one, without its title and its longer texts. The dialog names each item that it made, because a toast could cover it.
- **After creating** a toast names the item and offers to open it, in a list in the drawer. The list asks again at once. The focus goes back to the button that opened the dialog.

`create/definition.ts` turns the form of the server into fields and what a person wrote into a request.

## My work

Open **My work** after Inbox in the rail. Choose [Cross-project views](panoramas.md) next to it for a list that can include items assigned to other people. At `/my-work`, `MyWorkPage` from `@aster/work-items/mine` reads `listMyWork` across all projects the signed-in member can see. An item appears once, whether assigned directly, through an active workflow node or both. The server also says what an item waits for: the member, other people, the execution of a submitted step, or nothing while it is frozen.

- **By due date** starts with overdue items, then today, the rest of this week, later and items without dates. The reader’s local day and first day of the week decide the boundaries. A group appears with its first row. Its count sums the first page’s `dueDates` over the entire result.
- **By project** keeps the server’s order and joins rows of the same project across pages. Project headings have no count. Changing the grouping or **Show finished**, initially off, starts again without a cursor.
- **Filters by state** stand above the list with the number of items in each. An item with several reasons can count in more than one. Several filters add up. They appear when at least two states have items. The numbers stay while another list is read. A row names the state of its node, unless one filter already does. An ordinary assignment needs no such word.
- **Each row** shows the item’s own `dueDate`. The first two node names and the number of others fit in the summary. Hover or focus the link for every node and its date. The status uses the same colors as the item page. A check and quieter title mark a finished item, and its date is never overdue: with finished items the first group is called **Earlier**.
- **Open a row** to work in the drawer. Closing it returns focus to the link. A modified click or middle click opens the item’s own page. After a change the loaded pages stay in place until a fresh answer arrives. The server decides which items still belong. A failed reading offers another try.

`apps/web/src/my-work.tsx` loads the list separately from the drawer. Unit tests cover week boundaries, counts, reasons and transport. The browser flows cover paging, regrouping, the drawer, a completed item leaving the list, and recovery after a failed reading.

## My work time

Saving [working hours or the work calendar](organization.md#working-hours) invalidates both the My work time and people schedule queries. Both pages read the server’s latest capacity when opened.

The button "My work time" on My work leads to `/my-work/time`. `MyTimePage` from `@aster/work-items/my-time` reads `listMyWorkTime`: what the member logged on all items they can read, for a year at most.

- **The dates** begin with the current week. The arrows go one period further, and "This week" and "This month" stand ready beside the calendar.
- **The numbers** are those of the server for the whole period: what was logged, the time that was available, and the utilization. The available time follows the member's own daily hours and absences. The hours of the calendar stand below it when they differ. "Days without entries" counts days that are over, had time for work and have nothing logged.
- **Each day** is a bar in `AmountChart`. The short line marks the available time, and what goes beyond it is red. "Show as table" gives the same numbers.
- **The entries** follow by day, the newest first. One opens its item in the drawer. The page reads its numbers again when the drawer closes, because time can be logged there. An entry names its project but not the space, so the app looks the project up. Without it the row is no link.

`apps/web/src/my-time.tsx` loads by itself. Unit tests cover the days without entries, the groups and the bars. The browser flows cover the numbers, the table, other weeks, a failed reading and the drawer.

## Sprints

The pages of [the sprints](sprints.md) of a project come from `@aster/work-items/sprints`.

## The schedule of the people

`PeopleSchedulePage` shows who does what and when, over all projects of a space, at `/s/<space>/schedule`. The sidebar of the space leads there. It reads the members of the space and their work from the public API and changes nothing itself.

- **One lane for each person.** The lane names the person and counts the scheduled items, the hours and what has no dates yet. Bars of the same days stand below each other. An item with several stretches of work has a bar for each.
- **The color of a bar is its project.** The first six projects of an answer get different colors, and the card of the bar names the project.
- **The strip below the bars holds the planned hours** of each step of the scale: days, weeks, months and so on. It turns red when a step has more work than time. A line marks the exact days with too much, also when their week has room left. The server says how much fits into each day, for everybody or for one person. The header of the lane counts the days over, and its details name the dates. A search counts only what it finds.
- **A press on a bar opens the item** in the drawer, with everything that the page of one item can do. "Open the full page" leads there. After a change the schedule asks again. Until the answer is there, the old one stays.
- **Work without dates** has no bar. The menu "To schedule" lists it by person, and an entry opens its item.
- **Questions.** The toolbar chooses people, searches titles, hides people without scheduled work and orders the lanes by hours or by items. The dates and the zoom are those of the Gantt chart. Without chosen dates the chart begins a little before today and ends some weeks or months later, because the server answers at most a year in one question.
- **The answer comes in pages.** The next one follows when somebody scrolls near the end. People without any work stand at the end, once everything is there and nothing narrows the question. If a later page fails, the people before stay and the toolbar offers another try.
- **Everybody** asks for the whole space without sending member IDs. A selection can name up to 100 members. Agent avatars in the picker, lane headers and bar details use the space membership list.
- **Working days** come from the calendar of the server, with its holidays.

`people/lanes.ts` turns the answers into lanes. The page, the chart and the drawer load separately: the app loads `apps/web/src/schedule.tsx`, that file loads `work.tsx` with the drawer, and `people/chart-part.ts` loads the chart.

## Limits

- The list of a project groups by one field. A column of a status has no "New item", because the server chooses the first status. Lanes need columns by status. The board asks for the cards of each cell on their own. A cell of the table cannot choose a status that asks for fields. Only the saved settings and the quick filters in the address survive leaving the page.
- The grid shares its status choices across the column. A row with no allowed inline transition stays read-only in that column. For other rows the menu can include unavailable targets. The list checks the target against the row before sending a change and explains any refusal.
- The list uses the record revision for changes to a task's schedule. Editing a plan activity and its dependencies is a separate operation that needs the plan's schedule revision.
- Groups of fields have no kind yet. The page of one item leaves them out.
- The files of a comment cannot change after it was sent, and no filter asks for files.
- Tags have no filter, and the table does not change them. The editor suggests no tags of other items, because the server has no list of them.
- The Gantt chart shows no dependencies, and a person cannot draw one there.
- The calendar of the page of one item knows no holidays.
- Bars in the schedule of the people cannot be dragged.
- The table's undo history does not cover the drawer, moved bars, moved cards or bulk changes. Undo for archive and deletion belongs to the result toast.

## Stories and tests

- **File browser flows** cover a comment that waits for its files, dropping, another try and removing, a field that keeps a file which somebody else added, a picture and a PDF that open in the page, and a new item with a required file.
- **Board browser flows** read long columns in windows, move a card from the keyboard and by dragging, return a refused one, fill in the form of a step, confirm a move that archives, start an item with the value of its column or its lane, move a card to another column and lane at once, fold and edit in a grouped table, order rows by hand, and show a board that a viewer cannot change.
- **Lifecycle browser flows** cover following, refused changes, follower pages, freezing, termination and resumption, archive and Undo, stale Undo, reading and restoring archived items in place, denied restoration on a project row, deletion with and without recovery rights, and recovery from the project bin.
- **Story `Pages/Work items`:** `Table`, `Grouped`, `Gantt`, `Board` and `Calendar` inside the workspace frame. Bugs have other fields than requirements, and no schedule. A simulated server answers after 400 ms and refuses the title "fail".
- **Unit tests:** the formats of numbers and web addresses, timeline rows without a bar, the way from the public API to the schema and back, the query in the words of the server, the form for a new item, and the lanes of the people.
- **Browser tests** of the app open the page of one item over a simulated server: saves in order, a change by somebody else, a comment that is sent twice, and a viewer. They make new items: the fields of two types, a refusal of each kind, and a form that changed meanwhile. They also open the schedule of the people: the lanes and the drawer, each question of the toolbar, and an answer that breaks off. The project list opens at its end, filters and sorts, opens a drawer, saves a cell, handles a lost permission, changes several items together and preserves task dates when hours change.
