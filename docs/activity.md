# Activity of a work item

The feed shows what people and agents wrote about a work item and what changed, in one order. It stands at the end of the detail drawer. The comment composer below it is specified separately.

## Decisions

- **One list, not two.** Comments and changes belong together: a comment often explains the change above it. A filter shows only one kind.
- **Oldest first.** The newest entry stands at the end, next to the composer, as in a chat. Older entries load at the top.
- **Comments lead, changes whisper.** A comment has a frame and prose size. A change is one quiet line. Somebody who scrolls fast sees only the comments.
- **Reading is never disturbed.** Nothing moves under the eyes of a person who reads: not when older entries load, not when a new entry arrives, not when a text above grows.
- **Agents are teammates.** They write comments and make changes like people, with their own mark.

Everything lives in `@aster/ui`. The parts know nothing about requests, Markdown or permissions.

## Interface

```ts
type ActivityActor = {
  readonly name: string
} & (
  | {
      readonly kind: 'member'
      readonly memberId: string
      readonly src?: string
    }
  | { readonly kind: 'agent' | 'automation' | 'nobody' }
)

type ActivityTime = {
  readonly text: string // "5 minutes ago"
  readonly full: string // "December 21, 2026 at 10:24"
}

type ActivityValue = { readonly text: string; readonly hue?: OptionHue }

type ActivityChange = {
  readonly kind: 'change'
  readonly id: string
  readonly icon: IconName
  readonly actor: ActivityActor
  readonly text: string // "changed the status"
  readonly value?: { readonly from?: ActivityValue; readonly to: ActivityValue }
  readonly time: ActivityTime
}

type ActivityGroup = {
  readonly kind: 'group'
  readonly id: string // stays when the group grows
  readonly actor: ActivityActor
  readonly text: string // "made 5 changes"
  readonly time: ActivityTime
  readonly changes: readonly ActivityChange[]
}

type ActivityComment = {
  readonly kind: 'comment'
  readonly id: string
  readonly actor: ActivityActor
  readonly time: ActivityTime
  readonly edited?: string // "Edited"
  readonly body: ReactNode
  readonly menu?: ReactNode // react, reply, edit, delete
  readonly reactions?: ReactNode // `ReactionList`
  readonly thread?: ReactNode // `CommentThread`
  readonly delivery?:
    | { readonly state: 'sending'; readonly text: string } // "Sending…"
    | {
        readonly state: 'failed'
        readonly text: string // the reason
        readonly actions: readonly AgentRunAction[] // retry, edit
      }
}

type ActivityFeedProps = {
  readonly label: string // names the list
  readonly entries: readonly (
    ActivityChange | ActivityGroup | ActivityComment
  )[]
  readonly earlier?: AgentRunAction // loads older entries
  readonly unread?: { readonly from: string; readonly text: string } // "New"
  readonly reveal?: { readonly id: string; readonly marked: boolean }
  readonly latestText: (count: number) => string // "2 new"
  readonly toText: string // "to", between two values for screen readers
  readonly emptyText: string
}
```

## Layout

- **Two columns.** The mark column is 24 px wide, then 12 px of space, then the content. All names, texts and frames start at the same edge.
- **The line.** A vertical line of 1 px in `border-subtle` runs through the center of the mark column and joins the marks. It starts at the first mark and ends at the last one. No line shows through an avatar.
- 16 px stand between a comment and its neighbors, 4 px between two changes.

### A comment

- `Avatar` or `AgentAvatar` at 24 px in the mark column.
- A frame with `border-subtle`, `rounded-md` and `card`. Its header is 36 px high with 12 px at the sides: the name in `text-body` at weight 500, the time and `edited` in `text-caption` and `muted-foreground`, and the menu at the end. The name is cut first.
- The body in `text-body-lg` with 12 px at the sides and below. Long words and addresses wrap. A wide block, such as code, scrolls by itself, and the text around it stays. The one who renders the body takes care of that.
- The menu button shows on hover, on focus inside the comment, while its menu is open, and always on devices without hover. The header does not move when it appears.
- **Sending:** the text of `delivery` with a small `Spinner` replaces the time. The body keeps its color, because it is already said. There is no menu.
- **Files:** `files` stands below the body, usually a `FileList`.
- **Failed:** below the body, a row with `CircleAlert` and the reason in `destructive-text`, and the actions as small ghost buttons at its end. The row wraps in a narrow frame. A comment that failed keeps its text and its place. The reason is announced once.

- **Deleted:** a comment that others answered keeps its place. Its actor is `nobody`, its name says that it was deleted, and it has neither a body nor a menu.

### Reactions and replies

- **Tools stand in the header**, before the menu, and show with it: `ReactionPicker` and a button that starts an answer. A comment that nobody answered or reacted to is as quiet as before.
- **Reactions** are glyphs of the icon set, so they look the same on every system. `ReactionList` shows the ones that somebody chose, each with its count. The person's own have the colors of a selection. The tooltip names the people. The list and the picker are toolbars: one stop for the Tab key, arrows between the reactions.
- **A thread** stands below a line at the end of the frame. Its newest replies show at once. A disclosure says how many there are when some are missing, and opens all of them. The replies have avatars of 20 px and the text size of a form, and no frame of their own. There is one level: an answer to a reply joins the same thread.
- The caller loads all replies when a person opens the thread, and keeps the draft of an answer while the person looks elsewhere.

### A change

- One glyph of 16 px in `muted-foreground`, centered in the mark column. A change by an agent has the `Bot` glyph, one by automation `Zap`. A person has the `icon` of the change.
- One line of at least 28 px in `text-caption`: the name in `foreground` at weight 500, the text in `muted-foreground`, then the values, then the time in `muted-foreground`. It wraps between these parts. The time stays with the last part.
- **Values:** with a `hue` a `Tag`, otherwise plain text in `foreground`. An `ArrowRight` of 12 px in `muted-foreground` stands between the old and the new value. It is hidden from screen readers, which hear `toText`. A value longer than 200 px is cut and shows its full text on hover and focus.
- **Group:** the same line, with a chevron after the text. It opens the single changes below it, indented to the same edge as the text, and closes them. It follows the APG disclosure pattern and starts closed. A group that gets another change stays open or closed.

### Time

`time.full` shows in a tooltip on hover. It is also there for screen readers.

## Reading position

- The feed uses the scroll area of its pane. Outside of a pane it is a plain list.
- **The feed grows** (a new entry at the end, text that arrives under the same id, a failure row): when the pane was at its end, it stays at its end. Otherwise the first visible entry keeps its place, and a small button with `latestText` appears at the lower edge of the pane.
- **What is new:** entries after the last known id are counted as new, also when another entry was removed in the same update. Pressing the button goes to the first of them, and the button clears at the end of the list. When a filter shows another list, give the feed a new `key` so it starts fresh without a count.
- **Opening or closing a disclosure inside the feed** (a group, or a long entry in `AgentLog`): the pressed control keeps its place, also at the end.
- **Content outside the feed changes height:** when the start of the feed is visible, nothing scrolls. When the start of the feed is above the visible part, the first visible entry keeps its place.
- **Older entries at the start:** `earlier` is a button at the top of the list. When entries arrive before the first known one, the first visible entry keeps its place, also when the list was at its end.
- **`reveal`:** each new object brings its entry into view, once the entry is there. With `marked` the frame of that comment has `border-primary` as long as the object is passed. Use it for a copied link, and without `marked` for a comment that the person just sent.
- **`unread`:** a line in `selected-foreground` with its text at the end stands above the entry `from`. It takes its own space and does not move while the person reads.
- `AgentLog` shares this helper with the feed and keeps its behavior and its pictures.

## Keyboard and accessibility

- The feed is an ordered list named by `label`. Each comment is an `article` named by its author. A group has a real button.
- The mark column is decorative: names are in the text.
- When an update removes the control with the focus, for example a deleted comment, the focus goes to the list. Leave the focus alone if the person moved it. The agent panel has this rule already. Share its helper.
- New entries are not announced one by one. The button with their number is a polite status.

## Speed

Appending an entry or loading older ones renders only the new entries. 500 entries stay smooth, so there is no virtual list. The caller loads 50 at a time.

## Stories and tests

- **Story `UI/Activity`:**
  - `Feed`: an open `DetailDrawer` with a description `Textarea` above the segmented filter `Tabs` (All, Comments, Changes) and the feed (keyed by filter) as its body. The data tells one believable story of a work item with people, one agent and one automation. Buttons in the drawer's footer let another person comment, send a comment that arrives after a delayed answer, send one that the server refuses, and delete one entry while adding another in the same update. Loading older entries has a delayed answer too.
  - `States`: one sheet with every state of a comment and a change: member, agent and automation, edited, sending, failed, marked, a long name, a body with a long address and wide code, values with and without a hue, a cut value, a closed and an open group, the unread line.
  - `Empty`.
- **Component tests:** the names and order for screen readers, the group, the failed comment with its actions, uncut values without `tabIndex`, and that appending to 500 entries renders one entry.
- **Browser flows** in three engines: older entries keep the visible ones in place, a new entry at the end follows, a new entry while reading moves nothing and shows the button with the right number, the button goes to the first new entry, a group above the visible part opens without moving it, a visible group at the end opens without moving its button, content above the feed grows without scrolling when the start of the feed is visible and holds the first visible entry when above the viewport, `reveal` for an entry that arrives later, a refused comment at the end keeps its reason and Try again inside the viewport and can be sent again, deleting one entry while another arrives in the same update counts the new entry, the focus after a deleted comment, and the last entry of `AgentLog` growing at the end.
- **Pictures** in both themes: `Feed` at its end without the initial drawer outline, `States` at 580 px and at 320 px.
