# Comment composer and text editor

People write comments in the composer at the end of the detail drawer, and correct them in the feed. `@aster/editor` holds the editor. It is the only package that imports Tiptap and ProseMirror, and it uses the tree of [`@aster/markdown`](markdown.md) for reading and writing.

## Decisions

- **What you see is the comment.** The text in the editor looks like the comment in the feed: same size, same parts. There is no preview and no Markdown mode. Typing Markdown formats at once.
- **Quiet at rest.** One line with an avatar and a send button. Formats show only for selected text.
- **No text is ever lost.** Not when the item changes, not when sending fails, not when somebody presses `Escape`. What the editor cannot edit, such as a table of an agent, stays as it is.
- **Pages that only show comments load no editor.** It loads when the composer is shown. A press before that is remembered.
- **The caller owns requests and drafts.** The editor knows neither the server nor the item.

## Interface

```ts
type MentionCandidate = {
  readonly id: string
  readonly name: string
  readonly kind: 'member' | 'agent'
  readonly src?: string
  readonly detail?: string // "Design", tells two equal names apart
}

type ComposerMessage = {
  readonly text: string // Markdown, never empty
  readonly mentions: readonly string[] // ids in the text, each one once
}

type CommentComposerProps = {
  readonly text: string // the draft that the editor starts with
  readonly onTextChange: (text: string) => void
  readonly onSend: (message: ComposerMessage) => void
  readonly onCancel?: () => void // only while correcting a comment
  readonly sent?: string // the comment itself, when `text` is a draft of its correction
  readonly candidates: readonly MentionCandidate[]
  readonly avatar?: ReactNode
  readonly labels: ComposerLabels
}
```

`text` is read once. To load another text, give the composer a new `key`, such as the id of the item. `onTextChange` comes at most once in 300 ms while a person types, at once when the focus leaves the editor, and always before the composer goes away, except after Cancel.

With `onCancel` the composer corrects a comment: it has no avatar, starts with the focus at the end of the text, and shows Save and Cancel in place of the send button. Give it another `labels.text`, because a second composer stands on the page. Saving without a change is the same as Cancel. A correction that starts from a draft passes the comment as `sent`: the draft can then be saved as it is.

## Layout

- **At rest:** the avatar of 24 px, a frame in `input` with `rounded-md` on `card`, and the send button inside the frame at its end. The frame is 36 px high. The placeholder stands in `placeholder`.
- **With text:** the frame grows up to 240 px, then the text scrolls inside. The send button stays at the lower end.
- **Focus:** the frame has the focus ring of a text field, and the border of an invalid one when the text is too long.
- **Text:** `text-body-lg` and the parts of `text-parts.tsx`, with the same distances as in the feed. A block that cannot be edited stands on `sunken` as a whole and can be selected and removed, but not changed.
- **Notes** stand in one line below the frame in `text-caption`: that an agent will act, or how many bytes are left. The line takes no space while it is empty.

## Writing

- **Formats:** bold, italic, strike, code, link, list, numbered list, task list, quote and code block. There are no headings, tables or pictures to insert. The text of a field also has headings.
- **The bar** appears above selected text, 10 px away, with a button for each format that fits there. The pressed ones are marked. It never covers the selection, stays inside the drawer, and goes away with the selection. `Alt+F10` moves the focus into it, the arrows move inside, and `Escape` goes back to the text. It follows the APG toolbar pattern.
- **Links:** `Ctrl+K` or `⌘+K` opens one field in place of the bar. `Enter` sets the link, an empty field removes it. An address without `https://` gets it. An address that the feed would not link is refused with a reason. Pasting an address over selected text links the text.
- **Pasting** keeps the formats above and drops everything else. Pasted Markdown is read as Markdown, except in code and with `Shift`. A pasted table with two or more columns stays a table that cannot be edited. A pasted link brings its address only, and a dropped file is ignored.
- **Signs** format only when they touch the text between them, so `2 * 3 * 4` stays as it is. `- [ ] ` starts a task.
- **Keys:** `Enter` starts a paragraph or a list item, `Shift+Enter` a line. `Ctrl+Enter` or `⌘+Enter` sends. `Tab` moves a list item in and `Shift+Tab` out. Outside of a list `Tab` leaves the editor, so nobody is caught in it. The box of a task is a stop on the way.
- **Input methods:** while one is composing, no key sends, picks or closes anything.

## Mentions

- `@` opens the list at the caret. It opens at the start, after a space, after punctuation and after Chinese text, but not inside an address such as `ops@example.com`.
- Members and agents stand in two groups, at most eight entries at once. Typing filters by name, the best match first. The arrows move, `Enter` or `Tab` takes the entry, `Escape` closes the list and leaves the text. A list without a match closes by itself after a space.
- The editor keeps the focus, and the entry is announced through `aria-activedescendant`, as in the APG combobox pattern.
- A mention is one unit. One `Backspace` removes it.
- At most 20 different people. After that the list says so and offers only those who are already in the text.
- When the text mentions an agent, the note says that the agent will start to work.
- `mentions` always comes from the text itself, tables included. A member gets the name of today, and somebody who is no candidate stays in the text but is not in `mentions`.

## Sending

- The button is off while there is nothing but spaces. Pressing it, or the key, gives `onSend` the text and empties the editor. The focus stays.
- A comment that the server refuses stays in the feed with its reason. That is the business of the feed and the caller, not of the composer.
- The server takes 16,000 bytes. The note shows how many are left once fewer than 1,000 are, and how many are too much. Near the limit it follows every key. Then the button is off and explains why.
- `Escape` cancels a correction only when nothing has changed. Otherwise it does nothing, and Cancel has to be pressed.

## Files

Without `files` the composer takes none. With it there is a paperclip beside "Send", and a person can paste files into the text or drop them anywhere on the composer. The composer only passes them on: `onAdd` gets them, and `list` is what it shows below the text. While `waiting` has a text, a comment cannot be sent, and the text says why.

## Text of a field

`TextEditor` writes a longer text of an item, such as a description. It is the same editor with other rules:

- **Headings** are a format of their own: `## ` at the start of a line, or the button in the bar. A pasted heading stays one. In a comment it becomes a bold line.
- **More room:** the frame is at least 120 px high and grows up to 480 px. The buttons come into view with it.
- **Nobody is called:** `@` opens no list. A mention that is already in the text stays, and `people` gives its name.
- **`maxBytes`** is the limit of the field. Without `required` the text may be empty.
- **`focusRequest`** moves the caret to the end of the text, once. The caller makes a new object when a person opens the editor. The same object does nothing when the editor comes back with its tab. A correction of a comment works in the same way.
- **`actions`** says what is around it. With `saved`, `onSave` and `onCancel` it has the buttons of a correction, and the caller shows it in the `editor` of a `TextSection`. With `error` it stands in a form: it has a label and the error of the field, and the button of the form sends it.

`bytes` from `@aster/ui` counts the UTF-8 bytes of the text without loading the editor.

## Loading

`CommentComposer` in `@aster/editor` is small and draws the state at rest: a frame with the draft, or the placeholder, and a button over it. It loads the editor with `import()` as soon as it is shown. A press during loading is remembered: a spinner stands in place of the send button, and the editor takes the focus when it is there, unless the focus has moved on. Text typed before that is not kept. The next composer on the page starts with the editor at once. There is only one place to write, and it is the editor.

When loading fails, the note says so and offers to try again. A correction can still be cancelled. The draft is with the caller, so nothing is lost.

## Stories and tests

- **Story `UI/Text section`:** `Rest` with a text to change and an empty one, and `States` with a text that is saved and one that was refused.
- **Story `UI/Comment composer`:** `Rest`, `Written` with every format, `Selected` with the bar, `Limit`, and `Feed`, where a person can send, correct and lose nothing. The drawer story keeps a draft for each item.
- **Unit tests:** each random tree of the Markdown tests goes through the document of the editor and comes back unchanged. The rules of `@`, the order of the list, addresses, bytes and pasted text.
- **Browser flows** in three engines: typing Markdown, every key above, the list and the bar by keyboard, sending while composing, a press before the editor has loaded, a failed load and another try, and a table of an agent that survives a correction, parts from spreadsheets, documents and IDEs, and Cancel right after a key.
- **On the page of one item:** a text gets a heading, is saved, refused and emptied, and a step sends a text of its form.
- **Pictures** in both themes: each story at 480 px, the open list, the bar, the link field and a correction, and one at 320 px.
