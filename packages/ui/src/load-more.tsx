import { useLayoutEffect, useRef, useState } from 'react'
import { RowActionButton } from './controls'

export type LoadMoreProps = {
  // The list shows nothing and says so itself. Then only a screen reader hears that this was all.
  readonly empty?: boolean
  // Undefined when nothing is left.
  readonly more:
    | {
        readonly busy: boolean
        readonly failed: boolean
        readonly onLoad: () => void
      }
    | undefined
  readonly labels: {
    readonly load: string
    // The last attempt brought nothing.
    readonly failed: string
    readonly all: string
  }
}

// Brings the next part of a list. The button goes with the last part, so the news that this
// was all takes its place and the focus.
export function LoadMore({ empty = false, more, labels }: LoadMoreProps) {
  const [focused, setFocused] = useState(false)
  const [asked, setAsked] = useState(false)
  const [ended, setEnded] = useState<{ readonly focused: boolean }>()
  const end = useRef<HTMLParagraphElement>(null)
  if (more && ended) setEnded(undefined)
  // Another list that happens to be short says nothing.
  if (more && !more.busy && asked) setAsked(false)
  if (!more && asked) {
    setAsked(false)
    setFocused(false)
    setEnded({ focused })
  } else if (!more && focused) setFocused(false)
  useLayoutEffect(() => {
    if (ended?.focused === true) end.current?.focus({ preventScroll: true })
  }, [ended])
  function enter() {
    setFocused(true)
  }
  function leave() {
    setFocused(false)
  }
  if (more)
    return (
      <div className="flex">
        <RowActionButton
          quiet
          label={more.failed ? labels.failed : labels.load}
          busy={more.busy}
          onFocus={enter}
          onBlur={leave}
          onClick={() => {
            setAsked(true)
            more.onLoad()
          }}
        />
      </div>
    )
  return (
    ended && (
      <p
        ref={end}
        tabIndex={-1}
        className={
          empty ? 'sr-only' : 'px-3 text-caption text-muted-foreground'
        }
      >
        {labels.all}
      </p>
    )
  )
}
