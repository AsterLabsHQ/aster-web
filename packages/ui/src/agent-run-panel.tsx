import type { OptionHue } from '@aster/tokens'
import { CircleAlert } from '@aster/ui/icons'
import { useId, type ReactNode } from 'react'
import { AgentAvatar } from './avatar'
import { CardHeader, type CardActionProps } from './node-card'
import { usePanelFocus } from './panel-focus'

export type AgentRunState =
  | 'queued'
  | 'starting'
  | 'running'
  | 'waiting'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type AgentRunAction = CardActionProps
export type AgentRunPanelProps = {
  readonly level?: 2 | 3
  readonly agent: string
  readonly state: AgentRunState
  readonly stateText: string
  readonly origin: string
  readonly progress?: string | undefined
  readonly action?: AgentRunAction | undefined
  readonly menu?: ReactNode
  readonly question?: ReactNode
  readonly plan?: ReactNode
  readonly outcome?:
    | undefined
    | {
        readonly tone: 'neutral' | 'destructive'
        readonly text: string
      }
  readonly log?: ReactNode
}

const hues: Record<AgentRunState, OptionHue> = {
  queued: 'gray',
  starting: 'blue',
  running: 'blue',
  waiting: 'yellow',
  paused: 'gray',
  completed: 'green',
  failed: 'red',
  cancelled: 'gray',
}

function runTag(state: AgentRunState, text: string) {
  return { hue: hues[state], text }
}

export function AgentRunPanel({
  level = 2,
  agent,
  state,
  stateText,
  origin,
  progress,
  action,
  menu,
  question,
  plan,
  outcome,
  log,
}: AgentRunPanelProps) {
  const hasProgress = progress !== undefined && progress.trim() !== ''
  const id = useId()
  const { heading, enter, leave } = usePanelFocus()
  return (
    <section
      data-agent-run=""
      onFocusCapture={enter}
      onBlurCapture={leave}
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-3 rounded-md border border-border bg-card px-3 pb-3 wrap-anywhere text-card-foreground"
    >
      <div>
        <CardHeader
          announceState
          secondaryAction
          agentHeader
          name={agent}
          level={level}
          target={heading}
          id={id}
          avatar={<AgentAvatar decorative name={agent} size="md" />}
          state={runTag(state, stateText)}
          action={action}
          menu={menu}
        />
        <p className="flex flex-wrap gap-x-1 text-caption whitespace-pre-wrap text-muted-foreground">
          {origin.trim() !== '' && (
            <span className="flex min-w-0 items-end gap-1">
              <span className="min-w-0">{origin}</span>
              {hasProgress && (
                <span
                  aria-hidden="true"
                  data-agent-separator=""
                  className="shrink-0 text-faint-foreground"
                />
              )}
            </span>
          )}
          {hasProgress && <span className="min-w-0">{progress}</span>}
        </p>
      </div>
      {question}
      {outcome &&
        (outcome.tone === 'destructive' ? (
          <p className="flex items-start gap-2 text-body whitespace-pre-wrap text-destructive-text">
            <span className="mt-0.5 shrink-0">
              <CircleAlert />
            </span>
            {outcome.text}
          </p>
        ) : (
          <p className="text-body whitespace-pre-wrap">{outcome.text}</p>
        ))}
      {plan}
      {log}
    </section>
  )
}
