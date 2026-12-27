import { useMessages } from '@aster/i18n/automation'
import { Description, FormDialog, Select, type useOpening } from '@aster/ui'
import { useState } from 'react'
import { Application } from './application'
import { useWrite, type Actions, type Project } from './data'
import { failureText } from './feedback'
import type { Catalog } from './port'
import { ruleLine } from './registry'

export function Templates({
  project,
  dialog,
  actions,
}: {
  readonly project: Project
  readonly dialog: NonNullable<ReturnType<typeof useOpening<Catalog>>['now']>
  readonly actions: Actions
}) {
  const t = useMessages()
  const { templates, executors, configRevision } = dialog.value
  const [selected, setSelected] = useState(templates[0]?.id ?? '')
  const [app, setApp] = useState(
    executors.length === 1 ? (executors[0]?.id ?? '') : '',
  )
  const [tried, setTried] = useState(false)
  const { pending, submit, error, clear } = useWrite()
  const chosen = templates.find(({ id }) => id === selected)
  function activate() {
    setTried(true)
    if (!chosen || !app || chosen.rule) return
    void submit(
      () => actions.activate(chosen, app, configRevision),
      dialog.onClose,
    )
  }
  return (
    <FormDialog
      open={dialog.open}
      onClosed={dialog.onClosed}
      onOpenChange={dialog.onClose}
      returnFocus={dialog.returnFocus}
      title={t('autoTemplates')}
      description={t('autoTemplateHint')}
      submitLabel={t('autoActivate')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={error && t(failureText(error))}
      blocked={
        !chosen ||
        !!chosen.rule ||
        error === 'staleTemplate' ||
        error === 'activated'
      }
      onSubmit={activate}
    >
      <Select
        label={t('autoTemplate')}
        value={selected}
        disabled={pending}
        options={templates.map(({ id, name }) => ({ value: id, label: name }))}
        onValueChange={(id) => {
          setSelected(id)
          clear()
        }}
      />
      {chosen && (
        <Description>{ruleLine(t, project.definition, chosen)}</Description>
      )}
      {chosen?.rule ? (
        <Description>{t('autoAlreadyActive')}</Description>
      ) : (
        <Application
          executors={executors}
          value={app}
          disabled={pending}
          showErrors={tried}
          onChange={(id) => {
            setApp(id)
            clear()
          }}
        />
      )}
    </FormDialog>
  )
}
