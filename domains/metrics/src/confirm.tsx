import { useMessages } from '@aster/i18n/metrics'
import { ConfirmDialog } from '@aster/ui'
import { useState } from 'react'
import type { MetricBoard, MetricChart, MetricFailure } from './data/api'
import type { Opening } from './name-dialog'
import { useReason } from './reasons'

type Removal<T> = {
  saved: true | MetricFailure
  current?: T | null | undefined
}

export function DeleteDialog<T extends MetricBoard | MetricChart>({
  opening,
  item,
  title,
  remove,
  onRemoved,
}: {
  opening: Opening
  item: T
  title: string
  remove: (target: T) => Promise<Removal<T> | undefined>
  onRemoved?: () => void
}) {
  const t = useMessages()
  const reason = useReason()
  const [base, setBase] = useState(item)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  function send() {
    setBusy(true)
    void remove(base).then((answer) => {
      setBusy(false)
      if (!answer) return
      if (answer.saved === true) {
        opening.onClose()
        onRemoved?.()
      } else if (answer.current) {
        setBase(answer.current)
        setError(t('mbDeleteChanged', { name: answer.current.name }))
      } else setError(reason(answer.saved))
    })
  }
  return (
    <ConfirmDialog
      open={opening.open}
      returnFocus={opening.returnFocus}
      onOpenChange={opening.onClose}
      onClosed={opening.onClosed}
      title={title}
      description={base.name}
      confirmLabel={t('mbDelete')}
      cancelLabel={t('stepCancel')}
      pending={busy ? t('mbDeleting') : undefined}
      error={error}
      onConfirm={send}
    />
  )
}
