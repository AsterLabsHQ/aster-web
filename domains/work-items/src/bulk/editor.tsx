import { useMessages } from '@aster/i18n/bulk'
import { FormDialogSteps } from '@aster/ui'
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import type { BatchInput } from './api'
import type { CommandContext } from './context'
import { Review } from './review'

type Draft = {
  input: BatchInput
  summary?: ReactNode
  current?: ReadonlyMap<string, string>
}

export function useEditor(context: CommandContext) {
  const t = useMessages()
  const [draft, show] = useState<Draft>()
  const [loading, setLoading] = useState(false)
  const [reloaded, setReloaded] = useState<boolean>()
  function reload() {
    setLoading(true)
    void context.reload().then((ok) => {
      setReloaded(ok)
      setLoading(false)
    })
  }
  function back(refresh: boolean) {
    show(undefined)
    if (refresh) reload()
  }
  function review(
    input: BatchInput,
    summary?: ReactNode,
    current?: ReadonlyMap<string, string>,
  ) {
    show({ input, summary, ...(current && { current }) })
  }
  return {
    reload,
    loading,
    error:
      reloaded === undefined
        ? undefined
        : t(reloaded ? 'bulkConflict' : 'bulkReadFailed'),
    onReview: review,
    review: draft && (
      <Review
        context={context}
        input={draft.input}
        summary={draft.summary}
        current={draft.current}
        back={back}
      />
    ),
  }
}

export function Steps({
  context,
  children,
}: {
  context: CommandContext
  children: ReactNode
}) {
  const { open, onClosed, onClose, returnFocus } = context
  const reveal = useEffectEvent(() => context.quick?.reveal())
  useEffect(() => {
    reveal()
  }, [])
  return (
    <FormDialogSteps
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
    >
      {children}
    </FormDialogSteps>
  )
}
