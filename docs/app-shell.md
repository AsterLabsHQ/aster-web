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
- A clipped title takes Tab focus to show its full text. When it fits again, it keeps focus but leaves the tab order.

## In the product

`apps/web/src/frame.tsx` builds the frame from the public API. `@aster/spaces` owns the pages inside it.

| Address                           | Page                                                        |
| --------------------------------- | ----------------------------------------------------------- |
| `/`                               | The spaces of the member. It has no sidebar.                |
| `/inbox`                          | [The messages of the member](inbox.md). It has no sidebar.  |
| `/s/<space>`                      | The projects of the space                                   |
| `/s/<space>/p/<project>`          | The work item types of the project, without the hidden ones |
| `/s/<space>/p/<project>/members`  | [The members of the project](#members)                      |
| `/s/<space>/members`              | [The members of the space](#members)                        |
| `/s/<space>/settings`             | [The settings of the space](#space-settings)                |
| `/s/<space>/p/<project>/v/…`      | The same page until the pages of views exist                |
| `/s/<space>/p/<project>/r/<item>` | [One work item](work-items.md#the-page-of-one-item)         |

- The rail shows only what exists: [the search](search.md), the inbox with its unread messages, the spaces and the account menu with the theme, the density and "Sign out".
- The sidebar shows the current space and its projects. The switcher lists every space.
- A space or project that is missing or hidden from the member shows "This page isn’t available". The server does not say which of the two it is.
- Names stay in the query cache for a minute, so going from page to page does not ask again. When a later reading fails, the last answer stays.
- A 401 from any call checks the session again. When it ended, the sign-in takes the place of the frame, and nothing of the old session stays in memory.
- The frame, the menus and the pages load after the sign-in as one part. The page of a work item is a part of its own.

## Creating spaces and projects

- **Triggers:** `SpacesPage` puts a primary "New space" button at the end of its page header and offers the same action in its empty state. `SpacePage` puts a primary "New project" button at the end of its header and in its empty state once the space has loaded. Both pages receive these actions from `apps/web/src/frame.tsx`.
- **New space:** `NewSpaceDialog` uses `FormDialog` with one name input (1–120 characters after trimming). Submitting stays non-dismissible until settled. On refusal, the error appears inline and the typed name stays. On success, the spaces query refreshes before navigating to `/s/<space>`, and the next opening starts empty.
- **New project:** `NewProjectDialog` asks for a name (1–120 characters after trimming) and a template via card `RadioGroup`. It lists built-in templates (without `spaceId`) plus custom templates of the current space when the member is a space `admin`, followed by a "Blank project" choice. The first template is selected by default. When the chosen template has `sampleDataAvailable`, an unchecked "Include sample data" `Checkbox` appears below the cards. While templates load, `FormSkeleton` shows and submission is blocked; on failure, `EmptyState` offers a retry and submission stays blocked. Retries of the same payload reuse one `Idempotency-Key`. On success, the projects query refreshes before navigating to `/s/<space>/p/<project>`.
- **Lazy loading:** Both dialogs load on demand through `apps/web/src/create-place.tsx` so neither the dialogs nor the card radio group enter the initial shell bundle.

## Members

- **Ways in:** "Members" in the sidebar opens those of the space, the button in the header of a project those of the project. Both are the same page, `domains/spaces/src/members`, which loads on demand.
- **Who changes what:** an administrator of the place adds people, changes roles and removes members. Everybody else sees the list without controls. The search above the list filters by name.
- **A change** shows in the row at once and says "Saving…" until the server answers. A refusal puts the old role back and stands below the name: the last administrator stays, and so does a person whom work items still name.
- **Questions:** removing somebody, leaving, and giving up the own administrator role ask first. The request goes out when the question is closed, so the focus is in the row and moves on to the next one.
- **Adding people:** one form takes several people and one role. It sends them one after the other. When one is refused, those before are in, and the form keeps the others with the reason.
- **Departments:** removing takes away only the direct membership. When a department still holds one, the row stays and says so.
- After each change the app reads everything on the screen again, because rights decide what every other answer holds.

## Space settings

- **Ways in:** "Settings" appears below "Members" in `SpaceSidebar` only when the member has the `admin` role in the space. The page (`domains/spaces/src/settings`) loads on demand through `apps/web/src/settings.tsx`. Opening `/s/<space>/settings` without `admin` access shows an `EmptyState` stating that only space administrators can change settings.
- **Fields:** Name (1–120 characters after trimming), space icon (`SpaceIconPicker` with the seven `SpaceIconKey` choices, empty string for default), base time zone (`SearchSelect` populated from `Intl.supportedValuesOf('timeZone')` plus `UTC`, keeping the current value if absent), and "Mark late nodes" (`Switch`, explaining that completed nodes finished after their planned date are marked using dates in the chosen time zone).
- **Saving and conflicts:** The Save button stays disabled until a field changes, shows a busy indicator while locking all fields during the PUT request, displays a success toast and refreshes cached queries so the sidebar and switcher update immediately. On `409 stale_space_settings_revision`, settings reload from the server, locally edited fields stay intact, unedited fields adopt the latest values, and a conflict notice appears above the form without retrying automatically. Other refusals appear inline without discarding input.

## Motion

- Hover uses `duration-fast`. A section folds at once, like the groups of the table. The sidebar drawer slides in from the start edge. Its `scrim` fades like the one of Dialog. Everything follows the rules for reduced motion.

## Keyboard

- Links and buttons follow page order. Tab moves between links. Arrow keys belong to the tabs, menus and resize handle.
- `Escape` closes the sidebar when it is a drawer, and the focus returns to its button.
- When `page` changes and the focus was on something that is gone, it moves to `main`. A link in the rail or the sidebar keeps it.

## Stories and tests

- **Story `UI/App shell`, `Workspace`:** the whole frame with the rail, a sidebar with the features, pinned views and personal views, a page header with view tabs, and the board or the table below. Links change the page inside the story. **`Long`:** 60 views, long names, a folded section with the current view, three-digit counts. **`NoSidebar`:** the inbox. **`States`:** rail and sidebar interactions on one sheet.
- **Browser flows:** a plain click stays in the app, a click with `Ctrl` and the middle button do not, the skip link, the scroll position of the sidebar after following a link, folding with the current item inside, the menu of an item by pointer and by keyboard, resizing, the drawer below `md` with following a link and with growing the window, a low window, a wide table that does not move the frame.
- **Pictures** in both themes: `Workspace` at 1440 and at 700 px with the sidebar open, `Long`, every state of the rail and sidebar items on one sheet.
