# The app shell

This document specifies the frame around every page: the rail, the sidebar, the page header and the content. The looks follow section 9 of the [design system](design-system.md).

## Decisions

- **Links are links.** Everything in the rail and the sidebar leads to an address, so each entry is an `a` with a real `href`. Opening in a new tab, copying the address and the middle mouse button work as everywhere on the web. Only a plain click stays in the app.
- **The shell knows no routes.** The caller passes addresses and says which entry is current.
- **The frame stays, the content changes.** Going to another page mounts neither the rail nor the sidebar again. Their scroll position and the open sections stay.
- **One scroll area for each part.** The window itself never scrolls.

Everything lives in `@aster/ui`.

## Interface

```ts
type NavTarget = {
  readonly href: string
  readonly onFollow: () => void // a plain click or Enter
  readonly current?: boolean | 'ancestor' // true for this page, 'ancestor' for a parent
}

type AppShellProps = {
  readonly skipLabel: string // "Skip to content"
  readonly rail: ReactNode // an AppRail
  readonly sidebar?: ReactNode // a Sidebar; some pages have none
  readonly sidebarWidth?: number
  readonly onSidebarWidthChange: (width: number) => void
  readonly sidebarOpen: boolean // only below `md`
  readonly onSidebarOpenChange: (open: boolean) => void
  readonly labels: {
    readonly sidebar: string
    readonly resize: string
    readonly close: string
  }
  readonly page?: string // names the page, such as its address
  readonly children: ReactNode // a PageHeader and the content
  readonly mainRef?: RefObject<HTMLElement | null> // the page, for a dialog that gives it the focus
}

type AppRailProps = {
  readonly label: string // "Main"
  readonly home: NavTarget & { readonly label: string } // the brand mark
  readonly action?: RailAction // the search, above the items
  readonly items: readonly RailItem[]
  readonly endItems?: readonly RailItem[] // help
  readonly account: ReactNode // the avatar with its menu
}

// It opens something above the page, so it is a button and no link.
type RailAction = {
  readonly icon: IconName
  readonly text: string
  readonly keys: { readonly text: string; readonly shortcut: string }
  readonly onPress: (opener: RefObject<HTMLElement | null>) => void
}

type RailItem = NavTarget & {
  readonly id: string
  readonly icon: IconName
  readonly text: string
  readonly unread?: {
    readonly count: number
    readonly label: string // "12 unread"
    readonly format: CountBadgeProps['format']
  }
}

type SidebarProps = {
  readonly label: string // names the navigation
  readonly head: ReactNode // a SpaceSwitcher
  readonly children: ReactNode // SidebarSections
}

type SidebarSectionProps = {
  readonly title: string
  readonly action?: ReactNode // one IconButton, such as "Add view"
  readonly emptyText?: string
  readonly emptyAction?: {
    readonly label: string
    readonly onClick: () => void
  } // "Try again"
  readonly children?: ReactNode // SidebarItems; without any, `emptyText` shows. A Fragment counts as an item
} & (
  | { readonly open?: never; readonly onOpenChange?: never }
  | { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }
)

type SidebarItemProps = NavTarget & {
  readonly text: string
  readonly mark?: ReactNode // a TypeIcon or a glyph
  readonly count?: { readonly value: string; readonly label: string } // localized digits and full label
  readonly menu?: ReactNode
}

type SpaceSwitcherProps = {
  readonly label: string // "Switch space"
  readonly current: { readonly name: string; readonly mark: ReactNode }
  readonly children: ReactNode // the spaces as menu items, then "All spaces"
}

type PageHeaderProps = {
  readonly mark?: ReactNode // a TypeIcon
  readonly title: string
  readonly tabs?: ReactNode // the view tabs
  readonly actions?: ReactNode // at most one primary button
  readonly sidebarButton?: ReactNode // below `md`
}
```

## Frame

- Three columns: the rail (60 px, `shell`), the sidebar (224 px, `sidebar`, `border-subtle` at its end) and the page (`background`). They fill the window. The page is at least 0 px wide, so a wide table scrolls inside it and never moves the frame.
- **Landmarks:** the rail and the sidebar are `nav` elements with different names. The page is `main`. The header stands inside `main` and holds the only `h1`.
- **"Skip to content"** is the first element that takes the focus. It is visible only while it has the focus, above the rail, and moves the focus to `main`.
- **Sidebar width:** drag the end edge or Tab to its `PaneHandle`. Left and Right adjust the width by 8 px, or 32 px with Shift. Home and End set the minimum (200 px) and maximum (320 px). Enter finishes the adjustment. Escape cancels a drag. The caller stores the width. The sidebar stays open at its minimum width.
- The rail, sidebar and detail drawer share a thin scrollbar that overlays the content. A `border-subtle` line at the top of each scroll area shows when more content lies above.
- **Below `lg`** the sidebar keeps its width. **Below `md`** it leaves the frame. `PageHeader` then shows a button that opens it as a modal drawer from the start edge, next to the rail. Following a link closes it. When the window grows again, the sidebar returns to its place and the drawer is gone.

## Rail

- The brand mark, the action, the items, a free space, the end items, the account. Each item is at least 48 px high with an `lg` glyph above its `text-micro` label. The label can use the width of the rail less 2 px on each side. Show a hint only when the label is cut. The hint of the action names its keys.
- **States:** `muted-foreground` at rest, `shell-hover` on hover, `card` with `shadow-raised` and `foreground` for the current one. The current item has `aria-current="page"`, or `"true"` when a page below it is open.
- **Unread:** a destructive `CountBadge` at the upper end corner of the glyph, `99+` above 99. It belongs to the name of the link: "Inbox, 12 unread". It never changes the size of the item.
- When the window is low, only the items between the brand mark and the end items scroll.

## Sidebar

- The head stays in place. The sections scroll below it with equal padding on both sides.
- **Section:** the title at 28 px in `text-caption` and `muted-foreground`, with its action at the end. The action shows on hover, on focus, and always on touch. A foldable title is a button with a chevron. A folded section still shows its current item, so nobody loses the place.
- **Links without a title** stand in a `SidebarGroup` above the sections.
- **Item:** `control-md` high, `rounded-sm`, 8 px of padding, the mark in a column of 16 px, the text, the count in `muted-foreground` with `tabular-nums`. A long text is cut and gets the hint. Hover is `accent`. The current item is `selected` with `selected-foreground` at weight 500.
- **Menu of an item:** it takes the place of the count on hover, on focus and while it is open, so that the text never moves. The link and the menu button are two elements side by side, not one in the other.
- The current item is brought into view once when the sidebar appears, without an animation, and not again while a person scrolls.

## Space switcher

- `control-xl` high: the mark of the space at 24 px, its name at weight 600, and `ChevronsUpDown`. It opens a menu as wide as the switcher, with the spaces and a check at the current one.

## Page header

- 52 px, `card`, with a `border-subtle` line below. The mark in a 20 px slot, the title in `text-title`, the tabs, then the actions at the end.
- The title takes the width of its text. The tabs follow after 12 px. A long title shrinks to 6 rem before the tabs scroll sideways. A shorter title keeps its own width. The actions never shrink.
- Below `md`, a header with tabs and a labelled switch keeps the title and switch together and puts the tabs on a second line.
- A clipped title takes Tab focus to show its full text. When it fits again, it keeps focus but leaves the tab order.

## In the product

`apps/web/src/frame.tsx` builds the frame, and `pages.tsx` lists what each address shows. See [how to add a page](architecture.md#adding-to-the-app).

| Address                                 | Page                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/`                                     | The spaces of the member. It has no sidebar.                                                      |
| `/inbox`                                | [The messages of the member](inbox.md). It has no sidebar.                                        |
| `/my-work`                              | [My work](work-items.md#my-work) across projects. It has no sidebar.                              |
| `/views`                                | [Cross-project views](panoramas.md) available to the member. No sidebar.                          |
| `/views/<view>`                         | The combined list and the selected item in the shared drawer.                                     |
| `/settings`                             | [Personal settings](#personal-settings) for the current organization                              |
| `/organization`                         | [Organization settings](organization.md) for administrators, with applications and planning teams |
| `/members`                              | [The members of the organization](#members-of-the-organization). No sidebar.                      |
| `/recycle-bin`                          | [Recycled spaces, projects and cross-project views](#recycle-bin). No sidebar.                    |
| `/s/<space>`                            | The projects of the space                                                                         |
| `/s/<space>/p/<project>`                | The work item types of the project, without the hidden ones                                       |
| `/s/<space>/p/<project>/boards`         | [Metric boards of the project](metrics.md)                                                        |
| `/s/<space>/p/<project>/boards/<board>` | [Charts and their work items](metrics.md#chart-data)                                              |
| `/s/<space>/p/<project>/archive`        | [Archived and deleted work items of the project](#project-archive-and-recycle-bin)                |
| `/s/<space>/p/<project>/members`        | [The members of the project](#members)                                                            |
| `/s/<space>/p/<project>/settings`       | [The settings of the project](project-settings.md)                                                |
| `/s/<space>/p/<project>/m/<module>`     | [The list of a project](work-items.md#the-list-of-a-project) at its readable default or All       |
| `/s/<space>/members`                    | [The members of the space](#members)                                                              |
| `/s/<space>/groups`                     | [Groups of the space](#groups-of-a-space)                                                         |
| `/s/<space>/channels`                   | [Notification channels](#notification-channels)                                                   |
| `/s/<space>/settings`                   | [The settings of the space](#space-settings)                                                      |
| `/s/<space>/audit`                      | [The log of a space](#the-log-of-a-space)                                                         |
| `/s/<space>/p/<project>/v/<view>`       | [A saved list](work-items.md#saved-views) with optional quick filters                             |
| `/s/<space>/p/<project>/r/<item>`       | [One work item](work-items.md#the-page-of-one-item)                                               |

- The module and view routes share the same lazy list page. Both accept `record` for an item drawer. Changing the drawer preserves the list address. A readable default replaces the module address with the saved address. Selecting All in that module uses `?all=1` to bypass the default, including on reload. Other modules use their bare address.
- A saved link accepts `quickFilterIds`, a comma-separated list of up to ten distinct identifiers. Only the selected IDs travel with the link. The router rejects repeats, malformed IDs, arbitrary query text and parameters from other routes. A missing or unreadable view offers All for its module, or the first available module if the server no longer identifies the type.
- The rail starts with [search](search.md), the inbox with its unread count, My work, Cross-project views and Spaces, in that order. Like My work, Cross-project views can span several spaces, so opening the list never requires choosing a space first. The account menu at the end of the rail offers "Dark mode", "Compact", "Personal settings" and "Sign out". Organization administrators also have "Organization" below "Personal settings".
- The sidebar shows the current space and its projects. The switcher lists every space.
- A space or project that is missing or hidden from the member shows "This page isn’t available". The server does not say which of the two it is.
- Names stay in the query cache for a minute, so going from page to page does not ask again. When a later reading fails, the last answer stays.
- A 401 from a guarded request triggers a [session check](entry.md#session-renewal). If the session ended, sign-in replaces the frame at the same address and explains what happened to unsaved changes.
- The frame and menus load after sign-in. Pages such as personal settings and individual work items load on demand.

## Personal settings

Open "Personal settings" from the account menu. The rail stays in place. The page uses `PageSections` beside the current section, with a link for each section. The ordered list in `apps/web/src/personal.tsx` gives each section its ID, translated name, header icon and loader. The first entry opens at `/settings`. Following a link loads just the chosen section, and Back returns to the previous one.

- **Notifications** (`?section=notifications`) opens by default. [Each change saves immediately](inbox.md#notification-preferences). A refused change returns to its previous value with an explanation.
- **Sign-in and security** (`?section=security`) shows the [sessions and sign-in methods](entry.md#sessions-and-sign-in-methods) of this member. "Change password" is there when the session says that this account can change its password here. Personal accounts use the account center.
- **Appearance** (`?section=appearance`) and the account menu both use `useLookChoices`. Changing the theme or density updates the same page scope immediately, and `apps/web/src/look.ts` keeps both in this browser for the next visit. The first visit is light and comfortable. The deployment selects the language.

## Organization settings

Open [Organization](organization.md) from the account menu. Applications opens first. Planning teams, Work calendar, Working hours and Invitations each have a link. Back restores the previous section. The page loads the chosen section and its calls only for an organization administrator. The section registry lives in `apps/web/src/organization-sections.ts`.

## Creating spaces and projects

- **Triggers:** `SpacesPage` puts a primary "New space" button at the end of its page header and offers the same action in its empty state. `SpacePage` puts a primary "New project" button at the end of its header and in its empty state once the space has loaded. Both pages receive these actions from `apps/web/src/place-routes.tsx`.
- **New space:** `NewSpaceDialog` uses `FormDialog` with one name input (1–120 characters after trimming). Submitting stays non-dismissible until settled. On refusal, the error appears inline and the typed name stays. Retrying the same trimmed name reuses the `Idempotency-Key`. Submitting a different name gets a new key. On success, the spaces query refreshes before navigating to `/s/<space>`, and the next opening starts empty.
- **New project:** `NewProjectDialog` asks for a name (1–120 characters after trimming) and a template via card `RadioGroup`. It lists built-in templates (without `spaceId`) plus custom templates of the current space when the member is a space `admin`, followed by a "Blank project" choice. The first template is selected by default. When the chosen template has `sampleDataAvailable`, an unchecked "Include sample data" `Checkbox` appears below the cards. While templates load, `FormSkeleton` shows and submission is blocked; on failure, `EmptyState` offers a retry and submission stays blocked. Retries of the same payload reuse one `Idempotency-Key`. On success, the projects query refreshes before navigating to `/s/<space>/p/<project>`.
- **Lazy loading:** Both dialogs load on demand through `apps/web/src/create-place.tsx` so neither the dialogs nor the card radio group enter the initial shell bundle.

## Asking for access

When a space or project cannot open, the page checks availability before it asks for any request history. A hidden place and an unknown one keep the same unavailable page. An item link checks its project and stays at the original address. The app never offers project membership to someone who already has it but cannot see a particular item.

- **Request access** starts with Viewer for a project. You can choose Editor instead. A space request is for membership. Give a reason of up to 500 characters, optional for projects.
- **While waiting**, you can check the status or withdraw a project request. The page checks again every 30 seconds while in front. A grant refreshes the original page in place. After a rejection you can ask again if the place still accepts requests. Neither kind of decision carries a rejection note.
- **Inbox links** use `/p/<project>` and `/p/<project>/members` when the message identifies only the project. The workspace supplies its home space once the person can open it. A home-space administrator can review requests even without project membership.

## Members

**Requests** appears above the member search when the server lets you read the review queue. It shows the pending count once the last page is loaded. While there are more pages, it labels the number shown. Both queues use the same list and the same form in `domains/spaces/src/access/`. Project reviewers can grant either Viewer or Editor.

Rejection always asks for confirmation because a reviewer cannot reopen a request. Approval asks when the reviewer cannot change or remove the resulting membership on this page. After a competing decision the page reads that request again, explains what changed and refreshes the queue and members. It never resubmits a decision automatically.

- **Ways in:** "Members" in the sidebar opens those of the space, the button in the header of a project those of the project. Both are the same page, `domains/spaces/src/members`, which loads on demand.
- **Who changes what:** an administrator of the place adds people, changes roles and removes members. Everybody else sees the list without controls. The search above the list filters by name.
- The list and picker distinguish agents from people. A member with disabled access keeps their role and has an “Access disabled” label. The server decides which changes are allowed.
- **A change** shows in the row at once and says "Saving…" until the server answers. A refusal puts the old role back and stands below the name: the last administrator stays, and so does a person whom work items still name.
- **Questions:** removing somebody, leaving, and giving up the own administrator role ask first. The request goes out when the question is closed, so the focus is in the row and moves on to the next one.
- **Adding people:** one form takes several people and one role. It sends them one after the other. When one is refused, those before are in, and the form keeps the others with the reason.
- **Departments:** removing takes away only the direct membership. When a department still holds one, the row stays and says so.
- After each change the app reads everything on the screen again, because rights decide what every other answer holds.

### Hand over work

Project administrators can choose **Hand over work** in a person’s menu, including their own. If removal or leaving fails with `member_has_assignments`, the confirmation offers the same action. An item assignment or an active node without another eligible owner can block removal. The refusal does not distinguish them. The administrator must request removal separately after handover.

1. Choose another active person, assignment kinds and optionally up to 100 work item types. An empty type selection covers all types. Viewers can take ordinary assignments. The server checks eligibility for each role and unfinished node. Membership, permissions, history, comments, logged time and finished nodes stay unchanged.
2. Review the eligible total, overlapping counts of open items by kind, sole active ownership and blockers. Hidden items contribute only a count. Rejections have no titles, so numbered links open the items the server disclosed. **Start** sends the reviewed selection and hash. A changed or empty selection triggers a new preview and waits for confirmation.

The dialog and its server calls load on demand. The frame polls the batch every few seconds, including after navigation. When it ends, open project lists and My work refresh. If the dialog was closed, **View results** in the notice reopens the outcome. A batch covers at most 5,000 eligible items. After failures or a partial batch, **Preview remaining work** checks the same selection again. The server determines what still belongs to the original member.

## Members of the organization

- **Invite people** opens the [email invitation form](organization.md#invitations). After a successful batch the invitation list opens. **Working hours** in an active member’s menu opens [their hours and time away](organization.md#working-hours). Both actions load the same editors used in Organization settings.
- **Access:** "Organization members" appears in the rail only when `tenantAdmin` is true on the session. Opening `/members` without permission shows the unavailable state.
- **List:** `domains/identity/src/directory` loads on demand through `apps/web/src/directory.tsx`. It reuses `MemberList` with agent avatars, status tags ("Not activated", "Deactivated", "Left") and row action menus. Active members come first, then deactivated, then departed; each group sorts by name with `Intl.Collator`. The search filters by name or login.
- **Roles and actions:** only an organization owner (determined from the caller's own `tenantRole` in the list) can change roles; administrators see roles as read-only text. Changing one's own role, deactivating a member, or making a new link asks with `ConfirmDialog` first, because a new link ends the one before. Only active members can get another login. Agents have no login or password-link actions; departed members have no actions. Mutations run through `useQueue`, revert on refusal, and show the reason inline. A refusal for missing rights reads the session again, so the entry in the rail goes too.
- **Adding members and setup links:** `AddMemberDialog` validates name and login (`3–254` characters, starting with an ASCII letter, containing only ASCII letters, digits and `. _ + -`, trimmed and lowercased). On creation, the same dialog switches to the read-only one-time setup link with copy and expiry time, or offers a retry while noting the member was already added. Invite and password-reset actions reuse the same link view. Every opening is a new dialog, so a link never shows up for the next member, and nobody can close it while the link is on its way. The link stays in dialog component state only, never enters the query cache, URL, logs or toasts, and clears when the dialog unmounts.

Deactivating a person keeps assignments in place. The notice and the deactivated person’s menu offer [Hand over work](#hand-over-work). Choose one project at a time. The app checks project administration and membership before offering successors.

## Groups of a space

Space administrators open **Groups** between **Members** and **Settings**. Opening the address as anyone else shows the access requirement without requesting group data. If the server refuses access later, the page hides its contents and refreshes the space list.

- **Administrators** and **Members** show effective membership counts and the departments that grant the role. Members include the administrators. **Edit departments** saves both lists together at one revision. People in active subdepartments inherit the role. Administrators keep the higher role when both apply. The space must keep an active administrator.
- **Custom groups** show the server’s count of direct and department members. The directory loads ten rows at a time and gets their department names from each group’s details. Above ten custom groups, search matches part of a name across the whole list.
- **New group** takes a name of 1 to 120 characters, active space members and departments. Type part of a department name to search. Departments also include their active subdepartments. Only space members gain access through a custom group. Groups start active.
- **Edit** keeps the revision shown when editing began. After a conflict the form reads the latest version, reapplies your changes and asks you to review them. The same applies to the two system lists. Neither form saves again automatically.
- Clear **Active** to see the projects and templates you administer that reference the group, including drafts. The dialog follows every page of results before enabling **Save**. Confirm once to deactivate. The group stays in [project rules](project-settings.md#access) and grants no access while inactive. Edit it again to reactivate it.

The page and its server calls load from `apps/web/src/groups.tsx` on demand. The dialogs use the same named department picker. The app’s member picker shows only active choices and keeps a configured member who is no longer eligible visible for removal.

## Notification channels

Space administrators open **Channels** between **Groups** and **Settings**. The page, its texts and its calls load on demand. The page hides the directory immediately if access is revoked. Enabled channels are available in [project automation](project-settings.md#automation).

- **New channel** creates a Webhook or a Feishu bot. Use a public HTTPS address on port 443 without a query or fragment. The directory shows the host and signing status. Leave the address blank when editing to keep the current one.
- **Signing** works differently for the two kinds. Copy the Webhook secret as soon as you create the channel or confirm **Rotate secret**. It appears once, in that dialog only. For Feishu, enter the bot’s own secret. Leave it blank to keep the current one or explicitly remove it to turn off signing.
- **Edits** keep the revision you saw. If someone else saves first, the dialog shows the current settings alongside your edits. Review them and save again. Rotating or deleting requires a fresh confirmation after a conflict.
- **Delivery** stops for queued messages when you disable or delete a channel or replace its address or signing credentials. Messages already on their way may still arrive. The channel directory does not list the rules that use a channel.

## Space settings

Under **Access requests**, a space administrator chooses up to 50 members who can approve or reject requests. People in the organization can request access while at least one approver is active. Save an empty list to close new submissions. This block saves separately from the general settings and keeps the policy revision from the start of an edit. If someone else saves first, review their latest list and make the change again.

- "Settings" stands below "Channels" in the sidebar, for administrators of the space. Everybody else who opens the address learns who can change them.
- The page (`domains/spaces/src/settings`) loads on demand. It is one `PageForm` with the name, the icon, the time zone and whether late nodes are marked. Enter in the name saves like the button.
- The form keeps only what differs from the server. When somebody else saved first, nothing is sent again by itself: the own changes stay, the rest shows what is new, and the form asks to look at it.
- After saving, the app reads everything on the screen again, because the name and the icon stand in many places.
- Below the settings form, a "Move to recycle bin" block opens a destructive `FormDialog` that requires typing the exact space name before recycling.

## The log of a space

- **Access:** reached from the "Audit log" block above "Move to recycle bin" on `/s/<space>/settings`. There is no separate sidebar or space-menu entry; opening `/s/<space>/audit` without space administrator rights shows the same administrator-only state as settings.
- **Page and filters:** `domains/spaces/src/audit` loads on demand through `apps/web/src/audit.tsx`. Filter state stays in component state (never the URL): actor (`SearchSelect`, single, clearable), action type (`SearchSelect`, single, clearable, ordered by settings and permissions, projects and templates, views and charts), and date range (`DateField`, converted in the viewer's time zone to an inclusive `from` and exclusive next-day `to`). A new filter starts with the first page and a loading state; one that was shown a moment ago comes back at once and is read again. While the members are missing, the actor filter says so, and opening it again tries again.
- **Entries** appear newest first, 20 per page, grouped by the reader’s day. Each row names the actor and time and uses the resource name recorded at the event. When the event omits that name, the page can identify a member or project from the current directory. Unrecognized events appear as generic changes.
- **Details:** six kinds of events have some. "Details" opens them inside the row (`panel` and `actionExpanded` of `ActionList`) below the button, over the whole width of the row, and reads `getSpaceAuditEvent` the first time. They show only what changed, with the values before and after. The server sends an empty role for a member who was just added or removed.
- **Rights:** when the server refuses the log, the page hides it at once, reads the spaces again and shows the administrator-only state.

## Recycle bin

- **Moving to the recycle bin:** space administrators recycle a space from the bottom of `/s/<space>/settings` after typing its exact name. Project administrators open the "More" menu beside "Members" in the project header, choose "Move to recycle bin", and confirm in a destructive `ConfirmDialog`. Before sending the recycle request, the web adapter reads the latest lifecycle revision.
- **After recycling:** the app leaves the space or project (back to `/` or `/s/<space>`), refreshes queries, and shows a toast with an "Undo" action that restores it and reports the outcome.
- **The recycle bin page (`/recycle-bin`):** reached from the secondary "Recycle bin" button beside "New space" on `/`, and loaded on demand through `@aster/spaces/recycle-bin`. It lists recycled spaces and projects in two paginated sections (`usePages`), newest first, showing each name, deletion date, and the owning space name for projects when available. A separate [Cross-project views](panoramas.md#recovery) section has its own space picker and cursor.
- **Restoring:** each row shows busy state while restoring. On success, the row leaves the list, focus moves to the next row's restore button (or the previous one, or the list region), queries refresh, and a toast offers "Open". Failures explain the reason inline on the row. When both sections are empty, the page shows one empty state.

## Project archive and recycle bin

Open **More → Archive and recycle bin** in a project header. This page loads on demand. Each tab lists the newest entries first and has its own cursor. Rows show the title, code when assigned, type and time.

Editors and administrators can select several entries, or all loaded entries. In the archive they can restore them or move them to the recycle bin. In the bin they can recover them. [Review the selection](work-items.md#changing-a-selection) to see which items can change and the order of the changes. A refused action keeps the selection. **Bulk changes** opens the progress and results of project jobs.

- **Archived** lists both manually and automatically archived items. Each page comes from one archive request and shows when each item was archived. Project editors and administrators see **Restore**. The server checks the type’s restore rule when they select it. If the rule denies access, the item stays in the list with an explanation beside it.
- **Recycle bin** lists all deleted items for project administrators. The server shows editors only items they may see and recover. Viewers see the access requirement. The project member list supplies the name of the person who deleted each item when available.
- **Restore** sends the revision shown in that list. A changed item brings a fresh reading and requires a new decision. Recovering a deleted item keeps its former archive state. The result points to the archive or offers **Open** for an active item.

## Motion

- Hover uses `duration-fast`. A section folds at once, like the groups of the table. The sidebar drawer slides in from the start edge. Its `scrim` fades like the one of Dialog. Everything follows the rules for reduced motion.

## Keyboard

- Links and buttons follow page order. Tab moves between links. Arrow keys belong to the tabs, menus and resize handle.
- `Escape` closes the sidebar when it is a drawer, and the focus returns to its button.
- When `page` changes and the focus was on something that is gone, it moves to `main`. A link in the rail or the sidebar keeps it.

## Stories and tests

- `tests/browser/channel-flows.ts` covers a refused address, copying and rotating a one-time secret, competing edits and deletion, and access by a non-administrator.
- `tests/browser/group-flows.ts` covers the directory, department search, conflict recovery, deactivation, the last administrator, groups in project rules and access by a non-administrator.
- `tests/browser/account-flows.ts` covers opening personal settings, saving and reverting a notification choice, changing appearance from both places, ending sessions, linking and unlinking services, and renewing an active session.
- **Story `UI/App shell`, `Workspace`:** the whole frame with the rail, a sidebar with the features, pinned views and personal views, a page header with view tabs, and the board or the table below. Links change the page inside the story. **`Long`:** 60 views, long names, a folded section with the current view, three-digit counts. **`NoSidebar`:** the inbox. **`States`:** rail and sidebar interactions on one sheet.
- **Browser flows:** a plain click stays in the app, a click with `Ctrl` and the middle button do not, the skip link, the scroll position of the sidebar after following a link, folding with the current item inside, the menu of an item by pointer and by keyboard, resizing, the drawer below `md` with following a link and with growing the window, a low window, a wide table that does not move the frame.
- **Pictures** in both themes: `Workspace` at 1440 and at 700 px with the sidebar open, `Long`, every state of the rail and sidebar items on one sheet.
