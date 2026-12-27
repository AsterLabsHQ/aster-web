# Project metric boards

Open **Metric boards** from a project. The list links to the boards visible to the signed-in member. A tag identifies a restricted board. Project administrators can create boards. A board's own `canEdit` and `canDelete` control the remaining commands, including when a collaborator has different rights from the project administrator.

## Pages and reads

The shell loads `apps/web/src/metrics.tsx` for the two project addresses. It supplies the workspace definition, members, links, filter labels and work item drawer to `@aster/metrics`. The metrics messages load with the page. The list and board have separate reads. A board must match both the project and its home space before any charts load.

Each card waits for its first layout in the [metric grid](design-system.md#metric-charts). A chart can be unavailable even when its neighbours work. An unavailable card does not query the source. Readers see a note when permissions narrow the results. Retry reads just that card. Refresh invalidates the board, the chart list and its results in the current session. A chart that has yet to enter the screen reads its result when it arrives.

## Chart data

The first displayed dimension supplies category names. A second supplies series within each measure on bar, line and area charts. Tables keep the complete bucket tuples. The server returns buckets in query dimension order. Line and area charts default to chronological order on the displayed time axis. A date sort compares ISO keys. A name sort uses the reader's language and orders embedded numbers numerically. Empty groups come last in either direction.

The display limit counts categories on charts and rows in tables. With a second dimension, each category takes its place at its first occurrence in the sorted buckets and keeps all its series. Null values stay empty. Exact decimal comparison determines the order even when numbers are too large to draw. A value that cannot round-trip through a finite chart number within the safe integer range keeps the entire result in the table. The table always retains the original digits.

The query names the meaning of each key. A viewer can receive a display mapping without the query. In this case a key needs one unambiguous name in the known project definition and members. Unknown values say **Unknown**, empty groups say **None**, and the ungrouped result says **Total**. A hidden measure uses the chart title or its numbered display position.

Select a number to see its work items. Each request sends the full ordered keys and measure ID along with the board, chart and source revisions of the result. The dialog requests 50 items per page. A changed source stops paging, refreshes the chart and asks for a new selection. A board or chart revision conflict refreshes the whole board. Selecting an item opens the app drawer. For the combined **Other** value choose one of its original numbers in the table.

## Editing

Create and edit use one dialog. Choose this project's work items, a count or numeric measures, up to two groupings and the chart type. The list toolbar edits search, filter and order. The editor checks that one sort, the supported conditions, the selected dimensions and the measure count fit the query. Dates can use days, weeks starting on Monday, months or quarters.

Direct project queries bind column IDs to published fields. Numeric and percentage fields support aggregation. A single choice, a boolean or a date can group results. The service supports built-in dates but does not expose built-in type, status, assignee or priority columns for this source. A published priority choice field is available like other choices. The service rejects people and multi-choice fields as grouping columns. There is no preview of an unsaved board chart. A panorama query requires a saved panorama with its own source filters, membership and permissions.

Other sources, other objects, formulas, snapshots, pivots and settings the form cannot express open as a read-only summary. A layout change round-trips their saved settings. The server can withhold the source and query entirely. Such a chart cannot be replaced through the full-update operation.

The layout has exactly three keys, `{ "version": 1, "wide": false, "position": 0 }`. A finite position orders the cards and a wide card takes the whole row. The server order breaks ties. An unfamiliar layout takes half a row at its server index and survives edits unchanged. Moving a card gives only that card a position between its new neighbours. When positions are tied or too close for a distinct number between them, the card moves past the tied group.

Renaming retains the board filters. Edits and deletions use the revision visible when the dialog opened. A conflict reads the saved version. The draft stays available until the person chooses the saved settings or continues editing and saves again. The API does not supply the name of the last editor. A conflicting delete needs another confirmation.
