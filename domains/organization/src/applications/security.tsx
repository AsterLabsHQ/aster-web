import { useMessages } from '@aster/i18n/applications'
import { ConfirmDialog, FormDialog, Input } from '@aster/ui'
import { useState } from 'react'
import type { Credential, Installation } from './data/api'
import type { Actions } from './data/list'
import { failureText, type Dialog } from './feedback'
import { Secret } from './secret'
import { useWrite } from './write'

type Props = {
  readonly actions: Actions
  readonly dialog: Dialog<Installation>
}

export function RotateSecret({ actions, dialog }: Props) {
  const t = useMessages()
  const { pending, error, submit } = useWrite<Credential>()
  const [credential, showSecret] = useState<Credential>()
  const { id, name } = dialog.value
  if (credential)
    return (
      <Secret dialog={dialog} credential={credential} copy={actions.copy} />
    )
  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={t('appRotateQuestion', { name })}
      description={t('appRotateWarning')}
      tone="destructive"
      confirmLabel={t('appRotate')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      blocked={error === 'gone'}
      error={error && t(failureText(error))}
      onConfirm={() => {
        submit(() => actions.rotate(id), showSecret)
      }}
    />
  )
}

export function Uninstall({ actions, dialog }: Props) {
  const t = useMessages()
  const { pending, error, submit, clear } = useWrite<undefined>()
  const [value, setValue] = useState('')
  const { id, name } = dialog.value
  const matched = value === name
  return (
    <FormDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={t('appUninstallQuestion', { name })}
      description={t('appUninstallWarning', { name })}
      tone="destructive"
      submitLabel={t('appUninstall')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      blocked={!matched || error === 'gone'}
      error={error && t(failureText(error))}
      onSubmit={() => {
        if (matched) submit(() => actions.uninstall(id), dialog.onClose)
      }}
    >
      <Input
        label={t('appName')}
        value={value}
        onChange={(next) => {
          setValue(next)
          clear()
        }}
        error={value && !matched ? t('appNameMismatch') : undefined}
      />
    </FormDialog>
  )
}
