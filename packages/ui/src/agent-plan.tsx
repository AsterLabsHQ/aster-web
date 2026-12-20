import {
  Check,
  ChevronRight,
  CircleAlert,
  Clock,
  Minus,
  Pause,
} from '@aster/ui/icons'
import { Button } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { Fragment, useState, type MouseEvent } from 'react'
import { SpinnerArc } from './spinner'
import { useChanged } from './use-changed'

export type AgentPlanProps = {
  readonly label: string
  readonly steps: readonly {
    readonly id: string
    readonly text: string
    readonly state: 'pending' | 'active' | 'completed' | 'failed' | 'skipped'
    readonly stateText: string
  }[]
  readonly activity?: 'working' | 'waiting' | 'paused'
  readonly folded: (count: number) => string
}

type Step = AgentPlanProps['steps'][number]
type Activity = NonNullable<AgentPlanProps['activity']>
type Mark = Exclude<Step['state'], 'active'> | Activity

const stepRow = cva('flex min-h-control-sm gap-2 py-1', {
  variants: {
    state: {
      active: 'font-medium',
      completed: 'text-muted-foreground',
      pending: '',
      failed: '',
      skipped: '',
    },
  },
})

function StepMark({ mark }: { mark: Mark }) {
  switch (mark) {
    case 'working':
      return (
        <span className="flex text-info-text">
          <SpinnerArc />
        </span>
      )
    case 'waiting':
      return (
        <span className="text-option-yellow-text">
          <Clock />
        </span>
      )
    case 'completed':
      return (
        <span className="text-success-text">
          <Check />
        </span>
      )
    case 'failed':
      return (
        <span className="text-destructive-text">
          <CircleAlert />
        </span>
      )
    case 'paused':
      return <Pause />
    case 'skipped':
      return <Minus />
    case 'pending':
      return (
        <span className="size-3 rounded-full border border-border-strong" />
      )
  }
}

function stepMark(state: Step['state'], activity: Activity): Mark {
  return state === 'active' ? activity : state
}

function StepContent({
  state,
  text,
  stateText,
  activity,
}: Omit<Step, 'id'> & { activity: Activity }) {
  const mark = stepMark(state, activity)
  const changed = useChanged(mark)
  return (
    <>
      <Fragment key={mark}>
        <span
          aria-hidden="true"
          data-flow-mark={changed}
          className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-muted-foreground"
        >
          <StepMark mark={mark} />
        </span>
      </Fragment>
      <span className="sr-only">{stateText}</span>
      <span className="min-w-0 whitespace-pre-wrap">{text}</span>
    </>
  )
}

function foldCount(steps: readonly Step[]) {
  if (steps.length <= 6) return 0
  const firstOpen = steps.findIndex((step) => step.state !== 'completed')
  const completed = firstOpen < 0 ? steps.length : firstOpen
  return Math.max(0, completed - 1)
}

export function AgentPlan({
  label,
  steps,
  activity = 'working',
  folded,
}: AgentPlanProps) {
  const [expanded, setExpanded] = useState(false)
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus()
    setExpanded(!expanded)
  }
  const count = foldCount(steps)
  return (
    <div className="min-w-0 text-body wrap-anywhere text-foreground">
      {count > 0 && (
        <Button
          type="button"
          aria-expanded={expanded}
          onClick={toggle}
          className="flex min-h-control-sm max-w-full cursor-pointer items-center gap-2 rounded-sm pr-2 text-left text-caption text-muted-foreground hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
        >
          <span className={expanded ? 'shrink-0 rotate-90' : 'shrink-0'}>
            <ChevronRight />
          </span>
          {folded(count)}
        </Button>
      )}
      <ol aria-label={label}>
        {steps
          .slice(expanded ? 0 : count)
          .map(({ id, state, text, stateText }) => (
            <Fragment key={id}>
              <li className={stepRow({ state })}>
                <StepContent
                  state={state}
                  text={text}
                  stateText={stateText}
                  activity={activity}
                />
              </li>
            </Fragment>
          ))}
      </ol>
    </div>
  )
}
