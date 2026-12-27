import { useMessages } from '@aster/i18n/bulk'
import { useKept, useOnScreen, useQueue, useRefreshOf } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useId, useState, useEffect, useEffectEvent } from 'react'
import type { BatchInput, BatchPreview, BackgroundInput } from './api'
import type { Session } from './context'
import { changesIn, inverse } from './model'
import { reasonMessage } from './reason'
import { useRefreshBatch } from './refresh'
import { createSubmission } from './submission'

export type ReviewPlan =
  | {
      readonly input: BatchInput
      readonly preview: BatchPreview
      readonly job?: never
    }
  | { readonly job: BackgroundInput; readonly preview?: never }

type Reversal = { input: BatchInput; submitted: readonly string[] }
// A reversal can have different permissions from the original write.
function useUndo(context: Session) {
  const { api, projectId } = context
  const t = useMessages()
  const toast = useToast()
  const enqueue = useQueue()
  const refresh = useRefreshBatch(projectId)
  const opening = useId()
  const [back, prepare] = useState<Reversal>()
  const preview = useKept({
    kind: 'preview',
    name: ['bulk-undo', projectId, opening],
    read: (signal) =>
      back
        ? api.bulk.preview(projectId, back.input, signal)
        : Promise.resolve('failed'),
  })
  const read = useEffectEvent(preview.read)
  const finish = useEffectEvent(
    ({ input, submitted }: Reversal, hash: string | undefined) => {
      const ids = input.items.map((item) => item.id)
      const key = api.newKey()
      function undo() {
        if (hash === undefined) return
        void enqueue(async () => {
          const result = await api.bulk.apply(projectId, key, input, hash)
          refresh(ids)
          if (typeof result === 'string')
            toast.show({
              tone: 'destructive',
              title: t('bulkNotUndone'),
              detail: t(reasonMessage(result)),
            })
          else toast.show({ tone: 'success', title: t('bulkUndone') })
        })
      }
      toast.show({
        tone: 'success',
        title: t('bulkSaved', { count: ids.length }),
        ...(hash !== undefined && {
          action: { label: t('bulkUndo'), onSelect: undo },
        }),
      })
      context.onClose()
      context.onSuccess(submitted)
    },
  )
  useEffect(() => {
    if (!back) return
    let current = true
    void read().then((checked) => {
      if (!current) return
      const allowed =
        checked !== undefined &&
        typeof checked !== 'string' &&
        checked.canApply &&
        changesIn(checked).size === back.input.items.length
      finish(back, allowed ? checked.previewHash : undefined)
    })
    return () => {
      current = false
    }
  }, [back])
  return prepare
}

export function useCommit(context: Session) {
  const { api, projectId } = context
  const t = useMessages()
  const enqueue = useQueue()
  const shown = useOnScreen()
  const toast = useToast()
  const prepare = useUndo(context)
  const invalidate = useRefreshOf()
  const refresh = useRefreshBatch(projectId)
  const [key] = useState(api.newKey)
  const [saving, setSaving] = useState(false)
  const [reason, setReason] = useState<string>()
  const [submit] = useState(createSubmission)
  async function send(plan: ReviewPlan, finish?: () => void) {
    if (plan.job) {
      const result = await api.bulk.create(projectId, plan.job)
      if (typeof result === 'string') {
        if (result === 'failed')
          void invalidate({
            kind: 'preview',
            name: ['bulk-history', projectId],
          })
        return result
      }
      context.start(result)
      if (shown()) context.onClose()
      return
    }
    const { input, preview } = plan
    if (!preview.canApply || preview.previewHash === undefined) return
    const result = await api.bulk.apply(
      projectId,
      key,
      input,
      preview.previewHash,
    )
    if (typeof result === 'string') return result
    const ids = [...changesIn(preview)]
    refresh(ids)
    if (!shown()) return
    if ('accepted' in result) {
      toast.show({ title: t('bulkNoticeNode') })
    } else {
      const back = inverse(input, preview, result)
      if (back) {
        prepare({ input: back, submitted: input.items.map((item) => item.id) })
        return
      }
      toast.show({
        tone: 'success',
        title: t('bulkSaved', { count: ids.length }),
      })
    }
    if (finish) finish()
    else {
      context.onClose()
      context.onSuccess(input.items.map((item) => item.id))
    }
  }
  function apply(plan: ReviewPlan, finish?: () => void) {
    const result = submit(enqueue, shown, () => send(plan, finish))
    if (!result) return
    setSaving(true)
    void result.then((error) => {
      if (error !== undefined && shown()) {
        setReason(error)
        setSaving(false)
      }
    })
  }
  return { apply, saving, reason }
}
