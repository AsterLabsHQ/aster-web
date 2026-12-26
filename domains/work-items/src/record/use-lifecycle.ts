import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useKept, useOnScreen, useRefreshOf } from '@aster/platform'
import { useToast, type ReturnFocus } from '@aster/ui'
import { useState } from 'react'
import type {
  ItemApi,
  LifecycleRefusal,
  RecordDetail,
  RecordPlace,
} from './api'
import {
  lifecycle,
  lifecycleMessage,
  type ActionInput,
  type MenuAction,
} from './lifecycle'
import { historyName, type RecordQueue } from './use-record'

export type ItemActions = {
  readonly api: ItemApi
  readonly place: RecordPlace
  readonly queue: RecordQueue
  readonly onChanged?: (() => void) | undefined
}

export type ActionDialogProps = {
  readonly dialog: {
    readonly open: boolean
    readonly returnFocus: ReturnFocus
    readonly value: Command | 'followers'
    readonly onClose: () => void
    readonly onClosed: () => void
  }
  readonly item: ItemActions
  readonly detail: RecordDetail
  readonly submit: ReturnType<typeof useLifecycle>['submit']
}

export function useReasons(api: ItemApi, projectId: string, typeId: string) {
  return useAnswer({
    kind: 'metadata',
    name: ['termination-reasons', projectId, typeId],
    staleTime: 0,
    read: (signal) => api.reasons(projectId, typeId, signal),
    select: (reasons) => reasons,
  })
}

export function useFollowing(
  { api, place, queue }: ItemActions,
  detail: RecordDetail,
) {
  const t = useMessages()
  const toast = useToast()
  const shown = useOnScreen()
  const refresh = useRefreshOf()
  const [pending, setPending] = useState<boolean>()
  const followed = pending ?? detail.followed
  const count =
    detail.followerCount + Number(followed) - Number(detail.followed)
  function toggle() {
    if (pending !== undefined) return
    const action = followed ? lifecycle.unfollow : lifecycle.follow
    setPending(!followed)
    void queue.enqueue(async () => {
      const refusal = await action.call({ api, place })
      if (refusal === undefined) {
        // Following never advances the item revision.
        queue.kept.change(
          (now) =>
            now && {
              ...now,
              followed: !followed,
              followerCount:
                now.followerCount + Number(!followed) - Number(now.followed),
            },
        )
        void refresh({
          kind: 'detail',
          name: ['followers', place.projectId, place.recordId],
        })
      } else if (shown()) {
        toast.show({
          tone: 'destructive',
          title: t('itemFollowFailed'),
          detail: t(lifecycleMessage(refusal)),
        })
      }
      setPending(undefined)
      await queue.kept.refresh()
    })
  }
  return { followed, count, pending: pending !== undefined, toggle }
}

type Command = Exclude<MenuAction, { kind: 'copy' }>
export function useLifecycle(
  { api, place, queue, onChanged }: ItemActions,
  onDeleted?: () => void,
) {
  const { kept, row } = queue
  const { projectId, recordId } = place
  const t = useMessages()
  const toast = useToast()
  const refresh = useRefreshOf()
  const shown = useOnScreen()
  const tombstone = useKept({
    kind: 'preview',
    name: ['deleted-item', projectId, recordId],
    read: (signal) => api.tombstone(place, signal),
  })
  const subject = 'lifecycle/' + projectId + '/' + recordId
  function changed() {
    onChanged?.()
    void refresh({ kind: 'detail', name: historyName(place) })
    void refresh({ kind: 'detail', name: ['nodes', projectId, recordId] })
  }
  function refused(reason: LifecycleRefusal) {
    if (kept.get() === undefined) return
    toast.show({
      id: subject,
      tone: 'destructive',
      title: t('itemsNotChanged'),
      detail: t(lifecycleMessage(reason)),
    })
  }
  function recover(revision: string) {
    void queue.enqueue(async () => {
      const result = await lifecycle.recover.call({ api, place, revision })
      if (kept.get() === undefined) return
      if (typeof result === 'string') refused(result)
      else toast.show({ tone: 'success', title: t('itemRecovered') })
      changed()
      await kept.refresh()
    })
  }
  async function deleted() {
    if (shown()) onDeleted?.()
    row.move(undefined)
    kept.change(() => null)
    onChanged?.()
    // The DELETE has no body. Visibility in the bin grants recovery, and
    // only that entry has the tombstone revision needed to undo this deletion.
    const entry = await tombstone.read()
    if (kept.get() === undefined) return
    toast.show({
      id: subject,
      title: t('itemDeleted'),
      ...(entry && {
        action: {
          label: t(lifecycle.recover.text),
          onSelect: () => {
            recover(entry.revision)
          },
        },
      }),
    })
  }
  async function send(
    detail: RecordDetail,
    action: Command,
    input: ActionInput,
  ) {
    if (!detail.lifecycleActions.includes(action.kind)) return 'stale' as const
    const result = await action.call({
      api,
      place,
      revision: detail.record.revision,
      ...input,
    })
    if (typeof result === 'string') {
      if (action.kind === 'terminate') {
        void refresh({
          kind: 'metadata',
          name: ['termination-reasons', projectId, detail.record.typeId],
        })
      }
      if (result !== 'failed' && result !== 'invalid') {
        row.move(undefined)
        changed()
        await kept.refresh()
      }
      return result
    }
    if (result === undefined) {
      await deleted()
      return
    }
    row.move(result.revision)
    kept.change(
      (now) => now && { ...now, record: result, lifecycleActions: [] },
    )
    changed()
    const latest = await kept.read()
    if (latest === undefined && kept.get() !== undefined) {
      toast.show({
        id: subject + '/read',
        tone: 'destructive',
        title: t('recordNotLoaded'),
        action: {
          label: t('drawerRetry'),
          onSelect: () => {
            void kept.refresh()
          },
        },
      })
    }
    return
  }
  function submit(action: Command, input: ActionInput) {
    return queue.submit((now) => send(now, action, input))
  }
  function afterRestore(reason: LifecycleRefusal | undefined) {
    if (reason !== undefined) refused(reason)
    else toast.close(subject)
  }
  function act(action: Command) {
    void submit(action, {}).then((reason) => {
      if (action.kind === 'unarchive') afterRestore(reason)
      else if (reason !== undefined) refused(reason)
      else if (action.kind === 'archive') {
        const latest = kept.get()
        if (!latest) return
        toast.show({
          id: subject,
          title: t('itemArchived'),
          ...(latest.lifecycleActions.includes('unarchive') && {
            action: {
              label: t(lifecycle.recover.text),
              onSelect: () => {
                void submit(lifecycle.unarchive, {}).then(afterRestore)
              },
            },
          }),
        })
      }
    })
  }
  function copy(href: string) {
    void lifecycle.copy.call({ api, href }).then((ok) => {
      if (shown())
        toast.show(
          ok
            ? { tone: 'success', title: t('itemLinkCopied') }
            : { tone: 'destructive', title: t('itemCopyFailed') },
        )
    })
  }
  return { act, submit, copy }
}
