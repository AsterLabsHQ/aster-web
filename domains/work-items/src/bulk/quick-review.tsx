import { useMessages } from '@aster/i18n/bulk'
import { ErrorMessage, useToast } from '@aster/ui'
import { useEffect, useEffectEvent, useState } from 'react'
import type { ActiveList, QuickAction } from './context'
import { Steps } from './editor'
import { limits } from './model'
import { changedSincePreview, immediate } from './quick'
import { Review, ReviewStep, useReview, type ReviewProps } from './review'

type Props = ReviewProps & {
  forceReview?: boolean
  valuesOf?: (rows: ActiveList['rows']) => ReadonlyMap<string, string>
}

// Replaying the mount effect must not announce the same result twice.
function reportOnce(notify: () => void) {
  let sent = false
  return () => {
    if (sent) return
    sent = true
    notify()
  }
}

function Unchanged({ finish }: { finish: () => void }) {
  const t = useMessages()
  const toast = useToast()
  const [report] = useState(() =>
    reportOnce(() => {
      toast.show({ tone: 'success', title: t('bulkSaved', { count: 0 }) })
      finish()
    }),
  )
  useEffect(() => {
    report()
  }, [report])
  return null
}

// Keep the same observer, preview and request key when the result needs a dialog.
function Decide({ props, quick }: { props: Props; quick: QuickAction }) {
  const t = useMessages()
  const state = useReview(props)
  const { plan, error, loading, reason } = state
  const preview = plan?.preview
  const conflict =
    error === 'bulkConflict' ||
    error === 'bulkConflictKey' ||
    changedSincePreview(reason) ||
    preview?.items.some((item) => changedSincePreview(item.code)) === true
  const [current, show] = useState<ActiveList['rows'] | null>()
  const [revealed, reveal] = useState(false)
  const ready =
    preview !== undefined &&
    immediate(preview) &&
    reason === undefined &&
    !conflict
  if (loading !== true && !ready && !revealed) reveal(true)
  const submit = useEffectEvent(() => {
    if (plan && props.context.open) state.apply(plan, quick.finish)
  })
  const read = useEffectEvent(quick.read)
  const send = !revealed && ready
  useEffect(() => {
    if (send) submit()
  }, [send])
  useEffect(() => {
    if (!conflict) return
    let active = true
    void read().then((latest) => {
      if (active) show(latest?.rows ?? null)
    })
    return () => {
      active = false
    }
  }, [conflict])
  if (!revealed) return null
  const { context, summary } = props
  const details =
    current && props.valuesOf ? props.valuesOf(current) : props.current
  const review = conflict
    ? {
        ...props,
        context:
          current === undefined
            ? context
            : { ...context, items: current ?? [] },
        current: details,
        summary: (
          <>
            {summary}
            {current === null && (
              <ErrorMessage>{t('bulkReadFailed')}</ErrorMessage>
            )}
          </>
        ),
      }
    : props
  return (
    <Steps context={context}>
      <ReviewStep
        props={review}
        state={state}
        refreshed={conflict}
        reading={conflict && current === undefined}
      />
    </Steps>
  )
}

export function QuickReview(props: Props) {
  const { context, input, forceReview } = props
  const { quick } = context
  if (!quick) return null
  if (!input.items.length) return <Unchanged finish={quick.finish} />
  if (!quick.automatic || forceReview === true || limits(input) !== undefined)
    return (
      <Steps context={context}>
        <Review
          context={context}
          input={input}
          current={props.current}
          summary={props.summary}
        />
      </Steps>
    )
  return <Decide props={props} quick={quick} />
}
