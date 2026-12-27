# Organization settings

Open **Organization** in the account menu. Only organization administrators see the entry. The page uses the same `tenantAdmin` session flag as [Organization members](app-shell.md#members-of-the-organization). A direct visit without that role explains who can help. The server checks every request. If the role is lost, the section hides the data and the shell checks the session again.

## Applications

**Applications** opens at `/organization`. Each installed application shows its approved permissions, state and project count. Open **Projects** to manage access. Revoked installations appear separately, with no controls. Their grants have been deleted.

1. Choose **New application**, enter a name and select the permissions it needs. Only reading work items is selected initially. To install an application shared by another organization, choose the shared option and enter its exact identifier. The owner determines which permissions it can receive.
2. Registration and installation are separate requests. If installation fails, continue with the registered application. Closing the dialog leaves it in the unfinished list. Registration has no idempotency key. If the connection breaks during registration, check the refreshed list before starting again.
3. Save the client secret before closing the dialog. The secret is available only in this dialog after installation or rotation. It never enters a query, a URL, browser storage or diagnostics. **Rotate secret** immediately invalidates the previous secret and tokens. If the response was lost, check the installed list and rotate to issue a new one.
4. To run a [project automation rule](project-settings.md#automation), approve reading events and reading and writing work items. Give the application **Editor** access to that project. Assignment in rules is a separate permission for editors. It does not authorize direct assignment through the API. After removing and granting it again, publish a new revision of each rule that assigns people.
5. Grant changes require administrator access to both the organization and the project. A viewer cannot assign people. Downgrading removes that permission. The server does not expose a grant revision.
6. To uninstall, enter the application name. Its tokens and grants end and rules using it can no longer run.

The project list supplies names only for visible projects. A grant outside that list stays visible as unavailable. Its identifier is never used as a label.

## Planning teams

Open **Planning teams** at `/organization?section=planning-teams`. A new team is active. Choose at least one person or department and at least one space. Choose whether team members or everyone in those spaces can find the team. Direct members stay separate from membership through departments. The organization directory provides the department hierarchy without requiring a space administrator role.

The space picker can offer only spaces you belong to. Saved people, departments and spaces that are inactive or unavailable stay in the form until you remove them. Deactivating the team keeps its settings, moves it below active teams and makes it unavailable to workload views until reactivated.

An edit reads the team detail first. Every save sends all three lists, including empty ones. Updates also send the active setting and the revision reviewed in the form. After a conflict, compare the current settings with the form. Your edits stay, including explicit additions and removals, while untouched values come from the latest team. Review the result and save again.

## Work calendar

Open **Work calendar** at `/organization?section=work-calendar`. Select at least one working weekday. Enter hours and minutes such as `7:30` for the standard working day and the daily limit on time logged by each member across all projects. A limit of `0:00` removes the cap. The organization’s first calendar uses Monday to Friday, eight hours per day and no cap.

Choose a holiday region or clear it. The picker lists regions with imported data and keeps a previously selected region available. A subdivision shows its country and the published regional code. Only platform administrators import holidays.

**Add rule** makes a date a day off or a working day. For a repeating rule, enter a day interval and optionally an inclusive end date. The first matching rule wins, ahead of regional holidays and the usual weekdays. Use the handle to drag, press Up or Down, or use the move menu. Review the month beside the form. The server previews the draft, including makeup workdays and named holidays. A warning identifies a year without regional data. The separate regional list shows the dates before any overrides.

Saving sends the revision you reviewed. Unchanged durations are omitted. Clearing a region sends an empty string and removing the last rule sends an empty list. A change affects capacity and future scheduling. Existing dates stay in place. After a conflict, the editor shows the latest calendar and keeps your changes. An edited rule list stays together because its order determines which rules apply. Check it against the current list before saving again.

## Working hours

Use **Working hours** in an active member’s menu on [Organization members](app-shell.md#members-of-the-organization), or choose the member at `/organization?section=member-hours`. The default follows the organization calendar. An individual duration applies to every working day. The API has no recurring weekday overrides. An organization day off remains a day off.

Under **Time away**, give a start date and optionally the last day away. Enter the time still available on each working day, including `0:00` for a full day off. Up to 200 non-overlapping periods of up to 366 days each are saved in date order. The server caps available time at the working day’s duration. Reducing usual hours preserves existing periods.

Saving replaces the full list at the reviewed revision. Switching back to the organization calendar omits the personal duration. It keeps the periods unless you remove them. After a conflict the current settings appear beside your edits. Resolve any overlaps before saving again. The people schedule and My work time read capacity again after changes to either hours or the calendar.

## Invitations

On **Organization members**, choose **Invite people**. Paste up to 50 addresses separated by whitespace, commas or semicolons. The form identifies invalid or repeated addresses and keeps the list for corrections. Everyone joins as an organization member. Optionally grant roles in up to 20 spaces or projects. The server checks your right to grant them now and again when each person joins.

The batch succeeds or fails together. If one address already belongs to a member or has an open invitation, correct that entry and submit again. The server queues mail after creation. If the result is uncertain, check **Invitations** at `/organization?section=invitations` before sending again. The organization can send 200 invitations in 24 hours.

Open invitations show the inviter, date, status and expiry. **Send again** invalidates the old link and starts a new seven-day period. Wait at least one minute between sends. **Withdraw** closes the invitation. Both actions require confirmation. A competing decision refreshes the list for review. Addresses stay in the dialog and the session’s invitation results, outside page addresses and diagnostics.

Accepting and declining invitations require an account session outside this app. The [password setup](entry.md) page only sets a password for a member who already exists.

## Adding a section

Add a section to `apps/web/src/organization-sections.ts` in navigation order. Its entry supplies the ID, translated name, header icon and lazy loader. Its route file opens its own server adapter and renders the section from `@aster/organization`. The domain receives the calls and links from the web app. Use the on-demand `organization` language group. Register the loader, architecture fixtures and chunk budget with the new entry.

The unit tests cover request bodies, role checks, refusals and conflict handling. The browser flows in `tests/browser/organization-flows.ts`, `work-calendar-flows.ts`, `member-hours-flows.ts` and `invitation-flows.ts` exercise the shell and dialogs against simulated requests.
