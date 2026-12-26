import { useMessages } from '@aster/i18n/work-items'
import { usePages, type Answer } from '@aster/platform'
import {
  ActionList,
  AgentAvatar,
  Avatar,
  Button,
  ConfirmDialog,
  FormDialog,
  FormSkeleton,
  LoadMore,
  Select,
  Textarea,
} from '@aster/ui'
import { useState } from 'react'
import type { LifecycleRefusal, TerminationReason } from './api'
import {
  availableReasons,
  lifecycleMessage,
  type MenuAction,
} from './lifecycle'
import { useReasons, type ActionDialogProps } from './use-lifecycle'

function Followers({
  dialog,
  item: { api, place },
  detail,
}: ActionDialogProps) {
  const t = useMessages()
  const { answer, more } = usePages({
    kind: 'detail',
    name: ['followers', place.projectId, place.recordId],
    staleTime: 0,
    read: (cursor, signal) => api.followers(place, cursor, signal),
  })
  const title = t('itemFollowersTitle')
  const people =
    answer.state === 'ready' ? answer.value.flatMap(({ items }) => items) : []
  const agents = detail.members.filter(({ kind }) => kind === 'agent')
  return (
    <FormDialog
      open={dialog.open}
      returnFocus={dialog.returnFocus}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      title={title}
      description={t('itemFollowersDetail')}
      submitLabel={t('close')}
      onSubmit={dialog.onClose}
    >
      {answer.state === 'loading' ? (
        <FormSkeleton label={t('placesLoading')} single />
      ) : answer.state === 'failed' ? (
        <Button onClick={answer.onRetry}>{t('drawerRetry')}</Button>
      ) : (
        <ActionList
          label={title}
          empty={t('itemNoFollowers')}
          rows={people.map(({ memberId, name }) => ({
            id: memberId,
            name,
            mark: agents.some(({ id }) => id === memberId) ? (
              <AgentAvatar name={name} decorative />
            ) : (
              <Avatar memberId={memberId} name={name} decorative />
            ),
          }))}
          footer={
            <LoadMore
              empty={people.length === 0}
              more={more}
              labels={{
                load: t('inboxMore'),
                failed: t('inboxMoreFailed'),
                all: t('inboxMoreAll'),
              }}
            />
          }
        />
      )}
    </FormDialog>
  )
}

type Question = {
  readonly context: ActionDialogProps
  readonly action: Exclude<MenuAction, { kind: 'copy' }>
}
function Ask({
  context: { dialog, detail, submit },
  action,
  reasons,
}: Question & { reasons?: Answer<readonly TerminationReason[]> }) {
  const t = useMessages()
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<LifecycleRefusal>()
  const enabled =
    reasons?.state === 'ready' ? availableReasons(reasons.value) : []
  const missing = enabled.length > 0 && !enabled.some(({ id }) => id === reason)
  const over = Array.from(note).length > 1000
  const allowed = detail.lifecycleActions.includes(action.kind)
  const blocked =
    over ||
    missing ||
    !allowed ||
    (reasons !== undefined && reasons.state !== 'ready')
  const error =
    refusal !== undefined
      ? t(lifecycleMessage(refusal))
      : !allowed
        ? t('recordStale')
        : undefined
  const pending = busy ? t('gridSaving') : undefined
  function send() {
    if (busy || blocked) return
    setBusy(true)
    setRefusal(undefined)
    void submit(action, {
      ...(enabled.length > 0 && { reasonId: reason }),
      ...(note.trim() !== '' && { note: note.trim() }),
    }).then((result) => {
      setBusy(false)
      if (result === undefined) dialog.onClose()
      else setRefusal(result)
    })
  }
  if (action.ask === 'confirmation')
    return (
      <ConfirmDialog
        open={dialog.open}
        returnFocus={dialog.returnFocus}
        onOpenChange={dialog.onClose}
        onClosed={dialog.onClosed}
        title={t('itemDeleteTitle')}
        description={t('itemDeleteDetail')}
        tone={action.tone}
        confirmLabel={t(action.text)}
        cancelLabel={t('stepCancel')}
        blocked={blocked}
        pending={pending}
        error={error}
        onConfirm={send}
      />
    )
  const terminate = action.ask === 'reason'
  return (
    <FormDialog
      open={dialog.open}
      returnFocus={dialog.returnFocus}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      title={terminate ? t('itemTerminateTitle') : t('itemFreezeTitle')}
      description={terminate ? t('itemTerminateDetail') : t('itemFreezeDetail')}
      submitLabel={t(action.text)}
      cancelLabel={t('stepCancel')}
      pending={pending}
      blocked={blocked}
      error={error}
      onSubmit={send}
    >
      {reasons?.state === 'loading' && (
        <FormSkeleton label={t('placesLoading')} single />
      )}
      {reasons?.state === 'failed' && (
        <Button onClick={reasons.onRetry}>{t('drawerRetry')}</Button>
      )}
      {enabled.length > 0 && (
        <Select
          label={t('nodeReason')}
          placeholder={t('itemChooseReason')}
          value={missing ? '' : reason}
          disabled={busy}
          options={enabled.map(({ id, name }) => ({ value: id, label: name }))}
          onValueChange={setReason}
        />
      )}
      <Textarea
        label={t('itemNote')}
        value={note}
        onValueChange={setNote}
        error={over ? t('textMost', { most: 1000 }) : undefined}
      />
    </FormDialog>
  )
}

function Termination({ context, action }: Question) {
  const {
    item: { api, place },
    detail,
  } = context
  const reasons = useReasons(api, place.projectId, detail.record.typeId)
  return <Ask context={context} action={action} reasons={reasons} />
}

export function ActionDialog(context: ActionDialogProps) {
  const action = context.dialog.value
  if (action === 'followers')
    return (
      <Followers
        dialog={context.dialog}
        item={context.item}
        detail={context.detail}
        submit={context.submit}
      />
    )
  return action.ask === 'reason' ? (
    <Termination context={context} action={action} />
  ) : (
    <Ask context={context} action={action} />
  )
}
