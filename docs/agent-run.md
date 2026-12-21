# The run of an agent

This document specifies the panel that shows one run of an agent on a work item: what it was asked, how far it is, what it needs from a person, and how it ended. It stands in the detail drawer, above the activity.

## Decisions

- **A run is work, not a chat.** The panel leads with the plan and its current step. The log of single tool calls is there, but closed.
- **A question to a person comes first.** While the agent waits for an answer, the question stands above the plan and has the only primary button.
- **Only what is true.** The panel shows the states and steps that the server reports. It shows no percentage and no remaining time, because nobody knows them.
- **The person stays in control.** Pause is always one press away while the agent works. Cancelling keeps what the agent has already changed, and the caller says so before it happens.

Everything lives in `@aster/ui`. The parts know nothing about requests.

## Interface

```ts
type AgentRunState =
  | 'queued'
  | 'starting'
  | 'running'
  | 'waiting'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'

type AgentRunAction = {
  readonly label: string
  readonly onSelect: () => void
  readonly pending?: string
  readonly unavailable?: string
}

type AgentRunPanelProps = {
  readonly level?: 2 | 3 // of the heading, default 2
  readonly agent: string // the name
  readonly state: AgentRunState
  readonly stateText: string // "Running", "Waiting for your answer"
  readonly origin: string // "Assigned by Maya Patel 3 minutes ago"
  readonly progress?: string // "Step 2 of 4"
  readonly action?: AgentRunAction // pause, resume or run again
  readonly menu?: ReactNode // cancel and the rest
  readonly question?: ReactNode // an AgentQuestion
  readonly plan?: ReactNode // an AgentPlan
  readonly outcome?: {
    readonly tone: 'neutral' | 'destructive'
    readonly text: string
  }
  readonly log?: ReactNode // an AgentLog
}

type AgentPlanProps = {
  readonly label: string // "Plan"
  readonly steps: readonly {
    readonly id: string
    readonly text: string
    readonly state: 'pending' | 'active' | 'completed' | 'failed' | 'skipped'
    readonly stateText: string
  }[]
  readonly activity?: 'working' | 'waiting' | 'paused'
  readonly folded: (count: number) => string // "5 completed steps"
}

type AgentQuestionProps = {
  readonly label: string // "Question from Release agent"
  readonly text: string
  readonly answer?: {
    readonly label: string // "Your answer"
    readonly value: string
    readonly onValueChange: (value: string) => void
    readonly submitLabel: string
    readonly onSubmit: () => void
    readonly hint?: string
    readonly pending?: string
    readonly error?: string
  }
  readonly note?: string // "Only Maya Patel can answer"
}

type AgentLogProps = {
  readonly label: string // "Log"
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly entries: readonly {
    readonly id: string
    readonly time: string
    readonly kind:
      'state' | 'tool' | 'progress' | 'error' | 'question' | 'answer'
    readonly kindText: string
    readonly text: string
  }[]
  readonly earlier?: AgentRunAction // loads older entries
  readonly latestLabel: string // "Latest"
  readonly expandLabel: string // "Show all"
  readonly collapseLabel: string
  readonly emptyText: string
}
```

## Panel

- **Frame:** `card` with a `border`, `rounded-md` and 12 px of padding, like `NodeCard`. The header is 44 px high: `AgentAvatar` at 24 px, the name in `text-title-sm`, the state as a `Tag`, then the action as a small secondary button and the menu. The name is cut before anything else.
- Pass separate origin and progress texts without punctuation between them. The panel inserts a decorative middle dot, hidden from screen readers. It stays with the origin when the line wraps. Both texts use `text-caption` in `muted-foreground`.
- **State:**

| State       | Hue    | What the panel offers |
| ----------- | ------ | --------------------- |
| `queued`    | gray   | cancel                |
| `starting`  | blue   | pause, cancel         |
| `running`   | blue   | pause, cancel         |
| `waiting`   | yellow | the question, pause   |
| `paused`    | gray   | resume, cancel        |
| `completed` | green  | nothing               |
| `failed`    | red    | run again             |
| `cancelled` | gray   | run again             |

- The table tells the caller what to pass. The panel does not decide it, because permissions come from the server.
- **Order below the header:** question, outcome, plan, log. Parts that are absent leave no gap. 12 px between the parts.
- **Outcome:** the result in `text-body`, with line breaks kept. `destructive` puts `CircleAlert` before the reason, in `destructive-text`.

## Plan

- An ordered list. A row is at least 28 px high and has a mark of 16 px in its own column, level with the first line of the text. Long texts wrap.
- **Marks:** completed is `Check` in `success-text`. The active step defaults to `working`, with a spinner in `info-text`. Use `waiting` for a stationary `Clock` in `option-yellow-text` and `paused` for `Pause` in `muted-foreground`. Pending is a hollow circle in `border-strong`. Failed is `CircleAlert` in `destructive-text`. Skipped is `Minus` in `muted-foreground`.
- **Text:** the active step has weight 500 in `foreground`, completed steps `muted-foreground`, pending steps `foreground`. Nothing is struck through.
- **Long plans.** With more than 6 steps, the completed steps at the start fold into one row with `folded`, which opens them. The last completed step always stays visible. Opening and closing keeps the place of the row on the screen.
- A changed plan keeps its steps by id. A mark that changes uses the motion of `NodeFlow`: a fade and a small scale over `duration-base`, and nothing moves on the first paint.

## Question

- A box in the yellow subtle fill with `rounded-sm` and 12 px of padding. The label is `text-caption` at weight 500, the question `text-body` with its line breaks.
- **Answer:** a `Textarea` and a small primary button at the end of the next row. `Ctrl+Enter`, or `Cmd+Enter` on a Mac, submits. An empty answer cannot be sent: the button is disabled. The caller owns the text, so a draft survives closing the drawer and a refused request.
- While the answer is sent, the button is pending, the text stays and cannot be edited. An error stands below the text, like in every form.
- The optional hint describes the field. It wraps at the start of the button row in `text-caption` and `option-yellow-text`.
- Use "Waiting for your answer" and "Release agent asks you" when the viewer can answer. Otherwise omit `answer`, name the person in the state ("Waiting for Maya Patel"), label the box "Question from Release agent" and explain who can answer in the note.

## Log

- Closed at first: a row with a chevron and the label. Open: at most 320 px high with its own scrolling, on `sunken`.
- **An entry:** the time in `tabular-nums` and `muted-foreground`, then the text. A `tool` entry is in the mono stack. An `error` is in `destructive-text` with its glyph. The name of the kind is there for screen readers.
- A text of more than 3 lines is cut and gets "Show all". Texts are plain: no Markdown, no links, no HTML. They come from a machine, and some of them from foreign pages.
- **Following.** When the log is at its end, new entries keep it there. When a person has scrolled up, nothing moves, and a small "Latest" button appears at the lower edge. Loading earlier entries keeps the visible ones in place, even if the load button disappears later.
- Opening the log goes to its end. Entries share one resize observer. Appending an entry renders only the new row.

## Keyboard and accessibility

- The panel is a `section` named by its heading. The steps are list items, and each says its state in words.
- A change of `stateText` is announced politely, once. The log is not announced, because an agent writes faster than anyone can listen.
- When an update to the panel or any of its children removes the focused control, focus moves to the panel heading. Leave focus alone if the person moved it or it was outside the panel.
- The action keeps its element when it turns from pause to resume, so the focus stays.
- The scroll area of the log can be reached with `Tab` and scrolled with the keys.

## Stories and tests

- **Story `UI/Agent run`, `Live`:** a run that can be played by hand. "Next event" advances it: queued, starting, the plan arrives, steps complete, a question, the answer, the result. Pause, resume and cancel work at every moment, with a delayed reply. Cancel opens a destructive `ConfirmDialog`. Focus starts on Keep running and returns to the menu trigger on close. One answer is refused and keeps its text.
- **`States`:** all eight states. **`LongPlan`:** 14 steps with 9 completed. **`Log`:** 200 entries with long texts, an error, earlier entries to load.
- **Browser flows:** the focus after answering, pausing, resuming, completion and cancellation, focus outside the panel, a double press that sends one request, `Ctrl+Enter`, an input method that uses `Enter` while composing, the log that follows at its end and stays put elsewhere, loading earlier entries, folding a plan without a jump, one announcement per state.
- **Pictures** in both themes at 560 px: running, waiting, the states, the long plan, the open log. Running also at 320 px.
