# Cross-project views

Open **Cross-project views** in the rail to see the views available across your spaces. Each view has a home space, a visibility and a scope. The list response omits sources. For editable views the list reads each view's details and joins its disclosed sources to the visible project directory. A project appears once even when several types contribute. The server supplies no count of hidden sources.

## Reading a view

A title opens the same item drawer as My work. Back returns to the table. A direct link can carry the project and record together. Closing a directly linked drawer keeps the view open. Searches, criteria, cursors and revisions stay out of the address.

The table uses the shared Grid and its keyboard navigation. Column widths start at the project list defaults for each field kind. Resizing the window keeps the chosen widths. On narrow screens Grid can temporarily reduce the pinned title's visible width to leave room to scroll. The Type column next to the title shows the published task or item mark. Mapped cells use display labels supplied by the server. If an identifier cannot be resolved safely, open the item for its details. The table has no edit cursor.

- Search sends `search` and starts a new result. Only columns with `operationsKind` can take part in comparisons, ordering and grouping.
- The server accepts one sort, one grouping and a filter tree. The controls use the match and sort types of `@aster/view-query` and the shared filter toolbar. The server orders groups and supplies a group value per row. The grouped column moves forward in the table. There are no group totals.
- Saved operations apply until the reader overrides or explicitly skips them. Local choices never rewrite the view.
- Reaching the loaded edge requests the next cursor. The table retains up to twelve pages of rows. Returning to an evicted page checks its revision and row identities. A stale cursor starts a new result.
- The table and editor share one cached schema per project. Up to four schemas load at once. Type marks stay visible for projects already loaded. **Try again** retries only the failed projects. The editor keeps the other sources available and waits for all visible saved sources before enabling column mapping and saving.
- A fixed view contains particular items. Editors select loaded rows and confirm **Remove from view** in the bar of the selection, up to 500 at once. This leaves the items in their projects. Adding items from project lists is a separate command for a later release.

## Creating and changing a view

Choose **New view**, enter a name and choose a home space, visibility and scope. Only a home-space administrator can create a shared view. These three choices are fixed after creation. Each source is one project and one type. Edit conditions using fields the published schema permits for filtering. Saved filters outside the editor's supported comparisons and single all/any group remain intact unless explicitly removed.

**Suggest columns** matches fields by name and kind across every chosen source. Review the proposed headings and change individual mappings as needed. Changes send only the edited sections with the revision shown when the dialog opened. A rename leaves source bindings, saved operations and workload settings on the server. If someone else saved first, the draft stays open alongside the latest settings. Reopen to start from the current revision.

In a shared view, **Manage access** appears for people with `canManageAccess`. Choose the whole space or a restricted audience and assign viewer or collaborator access to members and permission groups. This dialog uses the access policy's own revision. If the administrator loses access during a save, the dialog hides the grants immediately, even if the next read fails. Granting access to a view does not grant access to its source items.

## Recovery

**Move to recycle bin** asks for confirmation and sends the displayed view revision. Open **Recycle bin** from Spaces, choose the home space under Cross-project views, and restore the view with the revision of its recycle bin entry.

## Implementation and coverage

The shell supplies navigation, the item drawer, project and space directories and the server adapter to `domains/panoramas`. It composes the space recycle bin with the view section. The table, editor, access dialog and language catalog load on demand. The hooks under `domains/panoramas/src/data` apply confirmed changes to the session's cached views. The API calls and validators live in `packages/transport/src/panorama*.ts`.

The focused cases in `tests/unit/panorama*.ts` cover transport, conflicts, grants, drafts, mapping, schemas and cursor behavior. `tests/unit/answers.test.ts` covers sharing, concurrency and cancellation. `tests/browser/panorama-flows.ts` covers navigation, search, paging, schema retries, editing, fixed membership, access and recovery.
