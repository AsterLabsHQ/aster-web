import { useMessages } from '@aster/i18n/space-settings'
import { useOnScreen } from '@aster/platform'
import {
  ConfirmDialog,
  CopyField,
  FormDialog,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Channel, SpaceChannelsApi } from './api'
import { useChannelWrite } from './data'
import { confirmedRequest } from './form'
import { channelSummary, issueText } from './texts'

export type DialogProps = Pick<
  FormDialogProps,
  'open' | 'onClosed' | 'returnFocus'
> & {
  readonly api: SpaceChannelsApi
  readonly onClose: () => void
}

export function SecretDialog({
  api,
  value,
  open,
  onClose,
  onClosed,
  returnFocus,
}: DialogProps & { readonly value: string }) {
  const t = useMessages()
  const present = useOnScreen()
  const [copied, setCopied] = useState<boolean>()
  const [focus] = useState({})

  async function copy() {
    const done = await api.copy(value)
    if (present()) setCopied(done)
  }

  return (
    <FormDialog
      open={open}
      title={t('channelIssued')}
      description={t('channelIssuedHint')}
      submitLabel={t('close')}
      onSubmit={onClose}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
    >
      <CopyField
        label={t('channelSecret')}
        value={value}
        copied={copied === true}
        copyLabel={t('channelCopy')}
        copiedLabel={t('channelCopied')}
        error={copied === false ? t('channelCopyFailed') : undefined}
        focusRequest={focus}
        onCopy={() => {
          void copy()
        }}
      />
    </FormDialog>
  )
}

export function ChannelQuestion({
  api,
  kind,
  channel,
  open,
  onClose,
  onClosed,
  returnFocus,
}: DialogProps & {
  readonly kind: 'delete' | 'rotate'
  readonly channel: Channel
}) {
  const t = useMessages()
  const [current, setCurrent] = useState(channel)
  const write = useChannelWrite(api, channel.id, setCurrent, onClose)
  if (write.issued !== undefined)
    return (
      <SecretDialog
        api={api}
        value={write.issued}
        open={open}
        onClose={onClose}
        onClosed={onClosed}
        returnFocus={returnFocus}
      />
    )
  const deleting = kind === 'delete'
  return (
    <ConfirmDialog
      open={open}
      title={t(deleting ? 'channelDeleteTitle' : 'channelRotateTitle', {
        name: current.name,
      })}
      description={t(deleting ? 'channelDeleteHint' : 'channelRotateHint', {
        channel: channelSummary(t, current),
      })}
      tone="destructive"
      cancelLabel={t('stepCancel')}
      confirmLabel={
        write.needsReload
          ? t('drawerRetry')
          : t(deleting ? 'channelDelete' : 'channelRotate')
      }
      pending={write.pending ? t('memberSaving') : undefined}
      blocked={write.gone}
      error={issueText(t, write.issue)}
      onConfirm={() => {
        if (write.needsReload) void write.reload()
        else void write.submit(confirmedRequest(kind, current))
      }}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
    />
  )
}
