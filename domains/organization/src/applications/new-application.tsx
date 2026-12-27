import { useMessages } from '@aster/i18n/applications'
import { Description, FormDialog, Input, RadioGroup } from '@aster/ui'
import { useState } from 'react'
import type { Application, Credential } from './data/api'
import type { Actions } from './data/list'
import { useWrite } from './write'
import { failureText, type Dialog } from './feedback'
import { planFor, type Draft } from './data/model'
import { Scopes } from './scopes'
import { Secret } from './secret'

function sourceOptions(t: ReturnType<typeof useMessages>) {
  return [
    { value: 'new', label: t('appRegister') },
    { value: 'shared', label: t('appShared') },
  ] as const
}

export function NewApplication({
  dialog,
  actions,
}: {
  readonly dialog: Dialog<Application | undefined>
  readonly actions: Actions
}) {
  const t = useMessages()
  const [registered, setRegistered] = useState(dialog.value)
  const [draft, setDraft] = useState<Draft>({
    source: 'new',
    name: '',
    identifier: '',
    scopes: registered?.scopes ?? ['work_items:read'],
  })
  const [credential, showSecret] = useState<Credential>()
  const { pending, error, submit, clear } = useWrite<Credential>()
  const [tried, setTried] = useState(false)
  const shared = draft.source === 'shared'
  const plan = planFor(draft, registered)
  const issue = error ?? (tried && typeof plan === 'string' ? plan : undefined)
  // The server does not accept a key to deduplicate a lost registration.
  const unknown = error === 'failed' && !registered && !shared
  function edit(change: Partial<Draft>) {
    setDraft({ ...draft, ...change })
    clear()
  }
  function install() {
    setTried(true)
    if (typeof plan === 'string' || unknown) return
    submit(() => actions.install(plan, setRegistered), showSecret)
  }
  if (credential)
    return (
      <Secret credential={credential} copy={actions.copy} dialog={dialog} />
    )
  return (
    <FormDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={
        registered ? t('appFinish', { name: registered.name }) : t('appNew')
      }
      description={
        registered
          ? t('appRegistered')
          : t(shared ? 'appSharedHint' : 'appNewHint')
      }
      submitLabel={t(
        registered
          ? 'appContinue'
          : shared
            ? 'appInstall'
            : 'appRegisterInstall',
      )}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('appInstalling') : undefined}
      blocked={unknown || (registered !== undefined && error === 'installed')}
      error={
        unknown
          ? t('appUnconfirmed')
          : issue &&
              issue !== 'name' &&
              issue !== 'identifier' &&
              issue !== 'scopes'
            ? t(failureText(issue))
            : undefined
      }
      onSubmit={install}
    >
      {!registered && (
        <>
          {shared ? (
            <Input
              label={t('appIdentifier')}
              value={draft.identifier}
              error={issue === 'identifier' ? t(failureText(issue)) : undefined}
              onChange={(identifier) => {
                edit({ identifier })
              }}
            />
          ) : (
            <Input
              label={t('appName')}
              value={draft.name}
              disabled={unknown}
              error={issue === 'name' ? t(failureText(issue)) : undefined}
              onChange={(name) => {
                edit({ name })
              }}
            />
          )}
          <RadioGroup<Draft['source']>
            label={t('appSource')}
            value={draft.source}
            disabled={pending || unknown}
            options={sourceOptions(t)}
            onValueChange={(source) => {
              edit({ source })
            }}
          />
        </>
      )}
      <Description>{t('appAutomationHint')}</Description>
      <Scopes
        value={draft.scopes}
        allowed={registered?.scopes}
        onChange={(scopes) => {
          edit({ scopes })
        }}
        error={issue === 'scopes' ? t(failureText(issue)) : undefined}
        disabled={pending || unknown}
      />
    </FormDialog>
  )
}
