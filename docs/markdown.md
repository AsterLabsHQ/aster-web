# Markdown text

People and agents write comments in Markdown. `@aster/markdown` reads that text, shows it and writes it back. It is small and does not know the editor, so a page that only shows comments does not load one.

## Decisions

- **One model.** `parse` turns Markdown into a small closed tree. The view draws this tree, and the comment editor will turn it into its own document and back. Nothing else interprets Markdown.
- **No text is lost.** Plain text that goes through `write` comes back as it was: `1 * 2 * 3`, a line of `---`, `# not a heading` and `C:\temp\*.log` stay plain text. Reading follows CommonMark, where a backslash before a sign hides, so a program that sends a Windows path puts it into code. What the model does not know is shown as its source.
- **Chinese text works.** `中文**加粗。**后面` is bold and `中文~~删除。~~后面` is struck out, although plain CommonMark says otherwise. Agents write this all the time.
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

- **Dialect:** CommonMark with tables, task lists, strikethrough and bare web addresses of GitHub, and the friendly rule for Chinese, Japanese and Korean emphasis. Two things differ from GitHub files. A single `~` is plain text, because Chinese writes ranges as `3~5 天`. A line break in the text is a line break, as in GitHub comments. A bare web address ends where Chinese, Japanese or Korean text begins, so `见 https://a.com，谢谢` links only the address. The same holds for signs outside ASCII.
- **One shape for one look:** a mark never stands inside itself or next to its twin, neighboring texts join, line breaks at the edges of a mark and spaces at the edges of bold and italic stand outside, and nothing is empty. `**a __b__**` and `**a b**` give the same tree.
- **Mentions** are links to `aster:member/<id>` whose text is the name, such as `[周明远](aster:member/…)`. The id has the canonical lowercase UUID form. Any other `aster:` address is plain text, and so is a mention inside a link or made with the picture syntax.
- **Links** go only to `http:` and `https:` with a host, and to `mailto:` with one address and at most a subject. An address with control characters or characters that turn the direction of the text around is none of these. With any other address, only the text of the link remains, and the address follows it in brackets. A picture becomes a link to its address with its description as the text. A reference link becomes an ordinary link. When its address is not allowed, both lines stay as they are, because `[INFO]: ready` in a log looks the same.
- **HTML,** footnotes and everything else outside the model become `source`, or plain text inside a line.
- **Writing:** `parse(write(blocks))` shows the same text with the same marks, apart from these: empty paragraphs, headings and quotes go away, line breaks and spaces move out of the edges of marks, spaces and line breaks at the ends of a paragraph go away, a task without text loses its box, a line break in a heading, a cell or code in a line becomes a space, `\|` in code in a cell becomes `|`, HTML without its end becomes a code block when something follows it, the title of a link and the words after the language of a code block go away, and a bare web address in a text becomes a link. The result has no line break at its end, and it stays readable: a line break has no backslash, and a Chinese character is not written as a code where the text works without it.
- **Limits:** below 32 levels of quotes and lists, the rest is shown as `source`. The time of the library grows with the square of the marks in a paragraph or cell, and deep marks overflow its stack. So a text is shown whole as `source` when the squares add up to more than 400², or when one line opens 200 levels, where two spaces of indent count as one. Marks in code do not count. No real comment comes near the limits. A body of 16,000 bytes parses in less than 100 ms, and in less than 500 ms if it is hostile.

## The view

- `MarkdownText` stands in the body of a comment, in `text-body-lg`. It brings no frame and no outer space: the first and last block have no margin.
- 8 px stand between blocks, 4 px between the items of a list.
- **Headings** have the size of the text at weight 600, because a comment has no outline of its own. They are paragraphs for screen readers, not headings, so they do not disturb the outline of the page. A text with an outline, such as a description, passes `title`, the level of the title above it. Then its headings are real ones on the levels below, without a gap.
- **Lists:** the marks stand in `muted-foreground`, 20 px of indent per level. A task list shows a small box in place of the mark, which cannot be pressed: `Check` on `primary` when done. A numbered list keeps its numbers beside the boxes. Screen readers hear `done` or `open`, and a copy of the text leaves the words out.
- **Quote:** a 2 px line in `border` at the start, text in `muted-foreground`.
- **Code in a line:** `font-mono` on `sunken` with `rounded-xs`. It wraps.
- **Code block and table** scroll sideways by themselves, with the scroll area of Base UI, and are in the tab order only when they have something to scroll. The scroll bar has its own space below. The text around them stays. A code block stands on `sunken`. A table has lines in `border-subtle` and a header at weight 500 on `sunken`.
- **Source** looks like a code block but wraps.
- **Bold** is weight 600, the heaviest that the project has.
- **Links** stand in `link` with an underline, because color alone does not tell them from the text. They open in a new tab with `rel="noopener noreferrer nofollow"`, and wrap anywhere.
- **A mention** is the name with `@` in `selected-foreground` on `selected`, `rounded-xs`, at weight 500. An agent also has the `Bot` glyph before the `@`. The name comes from `mention`. For an id that it does not know, the name stays plain text with `@`, because anybody can type a link with a made-up id and name. So the caller also names members who have left. A mention cannot be pressed, and it wraps like the text around it.
- All parts with colors live in `packages/ui`, in one file. `CodeSample` of the stories goes away: the story of the feed uses `MarkdownText`.
- The text is parsed once and again only when it changes, not when `mention` or `labels` do. A new comment in the feed does not parse the others.

## Stories and tests

- **Story `UI/Markdown text`:** `Comment`, a believable comment of an agent with everything it would use in a report: a heading, bold Chinese text with punctuation, a task list, a table, code and mentions. `States`: one sheet with every block and inline, nested lists, a wide table, wide code, an unknown member, a source block, and long words. `Hostile`: scripts, event handlers, `javascript:` links, pictures and deep nesting, all harmless.
- **The feed:** the comments in `UI/Activity` use `MarkdownText`.
- **Unit tests:** a table of samples for `parse` and `write`, among them every sample from "No text is lost" and every special character at the start of a line, in the middle of a word and next to Chinese text. A generator with fixed seeds builds some thousand random trees and checks that they come back. Hostile bodies stay within the time and the depth.
- **Browser flows** in three engines: a wide table and wide code scroll with the keyboard while the text stays, narrow ones do not take the focus, a link has the right target, and `Hostile` starts no request and no script.
- **Pictures** in both themes: `Comment` and `States` at 560 px, `States` at 320 px.
