import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useKept, useOnScreen, useRefreshOf } from '@aster/platform'
import { useToast, type ReturnFocus } from '@aster/ui'
import { useState } from 'react'
import type {
  ArchivedRecord,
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
        queue.update((now) => ({
          ...now,
          followed: !followed,
          followerCount:
            now.followerCount + Number(!followed) - Number(now.followed),
        }))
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
  onLeave: () => void,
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
  function undo(
    action: typeof lifecycle.unarchive | typeof lifecycle.recover,
    revision: string,
  ) {
    // The toast outlives the route. A later revision must never replace
    // the receipt that this person decided to undo.
    void queue.enqueue(async () => {
      const result = await action.call({ api, place, revision })
      if (kept.get() === undefined) return
      if (typeof result === 'string') refused(result)
      else if (action.kind === 'recover')
        toast.show({ tone: 'success', title: t('itemRecovered') })
      changed()
      await kept.refresh()
    })
  }
  function leave() {
    row.move(undefined)
    if (shown()) onLeave()
    onChanged?.()
  }
  function archived(revision: string) {
    leave()
    // Stop showing the old fields immediately. Only a new form can
    // grant actions on the archived item.
    kept.change(() => ({ archived: true, revision, lifecycleActions: [] }))
    void kept.refresh()
    toast.show({
      id: subject,
      title: t('itemArchived'),
      action: {
        label: t('recycleUndo'),
        onSelect: () => {
          undo(lifecycle.unarchive, revision)
        },
      },
    })
  }
  async function deleted() {
    leave()
    kept.change(() => null)
    // DELETE has no body. Only a matching row on the first page of the
    // permission-filtered bin grants undo and supplies its revision.
    const entry = await tombstone.read()
    if (kept.get() === undefined) return
    toast.show({
      id: subject,
      title: t('itemDeleted'),
      ...(entry && {
        action: {
          label: t(lifecycle.recover.text),
          onSelect: () => {
            undo(lifecycle.recover, entry.revision)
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
    if (action.kind === 'archive') {
      archived(result.revision)
      return
    }
    row.move(result.revision)
    queue.update((now) => ({ ...now, record: result, lifecycleActions: [] }))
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
  function act(action: Command) {
    void submit(action, {}).then((reason) => {
      if (reason !== undefined) refused(reason)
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
  return { act, submit, copy, archived }
}

// Restoring from a shared link leaves the route and drawer in place.
// If only the fresh read failed, retrying must not repeat the write.
export function useArchivedItem(
  { api, place, queue, onChanged }: ItemActions,
  record: ArchivedRecord,
) {
  const t = useMessages()
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<LifecycleRefusal | 'read'>()
  const restore = lifecycle.unarchive
  const retry = problem === 'read'
  const allowed = record.lifecycleActions.includes(restore.kind)
  const { kept } = queue
  async function run() {
    if (!retry) {
      const current = kept.get()
      if (
        !current ||
        !('archived' in current) ||
        current.revision !== record.revision ||
        !current.lifecycleActions.includes(restore.kind)
      ) {
        setProblem('stale')
        return
      }
      const result = await restore.call({
        api,
        place,
        revision: record.revision,
      })
      if (typeof result === 'string') {
        setProblem(result)
        if (result === 'stale' || result === 'gone' || result === 'forbidden')
          await kept.refresh()
        return
      }
      // Retire any read started before Restore and wait for a fresh form
      // before offering another action.
      kept.change(() => ({
        archived: true,
        revision: result.revision,
        lifecycleActions: [],
      }))
      onChanged?.()
    }
    const latest = await kept.read()
    setProblem(latest === undefined ? 'read' : undefined)
  }
  function start() {
    if (pending) return
    setPending(true)
    void queue.enqueue(run).finally(() => {
      setPending(false)
    })
  }
  return {
    error:
      problem === undefined
        ? undefined
        : retry
          ? t('recordNotLoaded')
          : t(lifecycleMessage(problem)),
    action:
      allowed || retry
        ? {
            label: retry ? t('drawerRetry') : t(restore.text),
            pending: pending ? t('gridSaving') : undefined,
            onClick: start,
          }
        : undefined,
  }
}
