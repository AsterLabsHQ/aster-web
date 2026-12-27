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

## Adding a section

Add a section to `apps/web/src/organization-sections.ts` in navigation order. Its entry supplies the ID, translated name, header icon and lazy loader. Its route file opens its own server adapter and renders the section from `@aster/organization`. The domain receives the calls and links from the web app. Use the on-demand `organization` language group. Register the loader, architecture fixtures and chunk budget with the new entry.

The unit tests cover request bodies, role checks, refusals and conflict handling. The browser flows in `tests/browser/organization-flows.ts` exercise the shell and dialogs against simulated requests.
