# Markdown text

People and agents write comments in Markdown. `@aster/markdown` reads that text, shows it and writes it back. It is small and does not know the editor, so a page that only shows comments does not load one.

## Decisions

- **One model.** `parse` turns Markdown into a small closed tree. The view draws this tree, and the comment editor will turn it into its own document and back. Nothing else interprets Markdown.
- **No text is lost.** What a person typed comes back as they typed it: `1 * 2 * 3`, a line of `---`, `# not a heading` and `C:\temp\*.log` stay plain text. What the model does not know is shown as its source.
- **Chinese text works.** `中文**加粗。**后面` is bold, although plain CommonMark says otherwise. Agents write this all the time.
- **The text is foreign.** It comes from people, agents and other programs. It never becomes HTML, loads nothing and cannot break the page.
- **The library stays inside.** Only this package imports `mdast` and `micromark`, and none of their types appear in its interface.

## Interface

```ts
type Inline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'break' }
  | { readonly kind: 'code'; readonly text: string }
  | {
      readonly kind: 'bold' | 'italic' | 'strike'
      readonly children: readonly Inline[]
    }
  | {
      readonly kind: 'link'
      readonly href: string
      readonly children: readonly Inline[]
    }
  | {
      readonly kind: 'mention'
      readonly memberId: string
      readonly name: string
    }

type ListItem = {
  readonly checked?: boolean // only in a task list
  readonly children: readonly Block[]
}

type Block =
  | { readonly kind: 'paragraph'; readonly children: readonly Inline[] }
  | { readonly kind: 'quote'; readonly children: readonly Block[] }
  | { readonly kind: 'code'; readonly language?: string; readonly text: string }
  | {
      readonly kind: 'list'
      readonly start?: number // only in a numbered list
      readonly items: readonly ListItem[]
    }
  | {
      readonly kind: 'heading'
      readonly level: 1 | 2 | 3 | 4 | 5 | 6
      readonly children: readonly Inline[]
    }
  | {
      readonly kind: 'table'
      readonly align: readonly ('start' | 'center' | 'end')[]
      readonly rows: readonly (readonly (readonly Inline[])[])[] // the first row is the header
    }
  | { readonly kind: 'rule' }
  | { readonly kind: 'source'; readonly text: string } // shown and written as it is

function parse(markdown: string): readonly Block[]
function write(blocks: readonly Block[]): string

type MarkdownTextProps = {
  readonly text: string
  readonly mention: (
    memberId: string,
  ) => { readonly name: string; readonly agent: boolean } | undefined
  readonly labels: {
    readonly done: string // a checked item of a task list
    readonly open: string
    readonly code: string // names a code block that scrolls
    readonly table: string // names a table that scrolls
  }
}
```

## Reading and writing

- **Dialect:** CommonMark with tables, task lists, strikethrough and bare web addresses of GitHub, and the friendly rule for Chinese, Japanese and Korean emphasis. Two things differ from GitHub files. A single `~` is plain text, because Chinese writes ranges as `3~5 天`. A line break in the text is a line break, as in GitHub comments.
- **One shape for one look:** a mark never stands inside itself or next to its twin, neighboring texts join, and nothing is empty. `**a __b__**` and `**a b**` give the same tree.
- **Mentions** are links to `aster:member/<id>` whose text is the name, such as `[周明远](aster:member/…)`. The id has the canonical lowercase UUID form. Any other `aster:` address is plain text.
- **Links** go only to `http:`, `https:` and `mailto:`. With any other address, only the text of the link remains, and the address follows it in brackets. A picture becomes a link to its address with its description as the text. A reference link becomes an ordinary link.
- **HTML,** footnotes and everything else outside the model become `source`, or plain text inside a line.
- **Writing:** `parse(write(blocks))` shows the same text with the same marks, apart from these: empty paragraphs go away, spaces and line breaks at the ends of a paragraph go away, a task without text loses its box, a line break in a heading or a cell becomes a space, and a bare web address in a text becomes a link. The result has no line break at its end, and it stays readable: a Chinese character is never written as a code where the text works without it.
- **Limits:** at most 32 levels of quotes, lists and marks, and 600 marks in one paragraph. The time of the library grows with the square of the marks, and deep quotes overflow its stack. A text beyond the limits is shown whole as `source`. No real comment comes near them. A body of 16,000 bytes parses in less than 100 ms, and in less than 500 ms if it is hostile.

## The view

- `MarkdownText` stands in the body of a comment, in `text-body-lg`. It brings no frame and no outer space: the first and last block have no margin.
- 8 px stand between blocks, 4 px between the items of a list.
- **Headings** have the size of the text at weight 600, because a comment has no outline of its own. They are paragraphs for screen readers, not headings, so they do not disturb the outline of the page.
- **Lists:** the marks stand in `muted-foreground`, 20 px of indent per level. A task list shows a small box in place of the mark, which cannot be pressed: `Check` on `primary` when done. Screen readers hear `done` or `open`.
- **Quote:** a 2 px line in `border` at the start, text in `muted-foreground`.
- **Code in a line:** `font-mono` on `sunken` with `rounded-xs`. It wraps.
- **Code block and table** scroll sideways by themselves, with the scroll area of Base UI, and are in the tab order only when they have something to scroll. The scroll bar has its own space below. The text around them stays. A code block stands on `sunken`. A table has lines in `border-subtle` and a header at weight 500 on `sunken`.
- **Source** looks like a code block but wraps.
- **Bold** is weight 600, the heaviest that the project has.
- **Links** stand in `link` with an underline, because color alone does not tell them from the text. They open in a new tab with `rel="noopener noreferrer nofollow"`, and wrap anywhere.
- **A mention** is the name with `@` in `selected-foreground` on `selected`, `rounded-xs`, at weight 500. An agent has the `Bot` glyph in place of the `@`. The name comes from `mention`. For a member that it does not know, the name from the text is shown on `muted` in `muted-foreground`. A mention is one unit and cannot be pressed.
- All parts with colors live in `packages/ui`, in one file. `CodeSample` of the stories goes away: the story of the feed uses `MarkdownText`.
- The text is parsed once and again only when it changes. A new comment in the feed does not parse the others.

## Stories and tests

- **Story `UI/Markdown text`:** `Comment`, a believable comment of an agent with everything it would use in a report: a heading, bold Chinese text with punctuation, a task list, a table, code and mentions. `States`: one sheet with every block and inline, nested lists, a wide table, wide code, an unknown member, a source block, and long words. `Hostile`: scripts, event handlers, `javascript:` links, pictures and deep nesting, all harmless.
- **The feed:** the comments in `UI/Activity` use `MarkdownText`.
- **Unit tests:** a table of samples for `parse` and `write`, among them every sample from "No text is lost" and every special character at the start of a line, in the middle of a word and next to Chinese text. A generator with fixed seeds builds some thousand random trees and checks that they come back. Hostile bodies stay within the time and the depth.
- **Browser flows** in three engines: a wide table and wide code scroll with the keyboard while the text stays, narrow ones do not take the focus, a link has the right target, and `Hostile` starts no request and no script.
- **Pictures** in both themes: `Comment` and `States` at 560 px, `States` at 320 px.
