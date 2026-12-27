import { useMessages } from '@aster/i18n/planning-teams'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FormDialog,
  FormSkeleton,
  type useOpening,
} from '@aster/ui'
import { useState } from 'react'
import type { PlanningTeamsApi } from './api'
import { useTeamEditor, type Problem } from './data'
import { TeamFields } from './fields'
import { teamProblem } from './form'

function errorOf(
  t: ReturnType<typeof useMessages>,
  reason: Problem | undefined,
) {
  switch (reason) {
    case 'invalid':
      return t('recordInvalid')
    case 'forbidden':
      return t('teamForbidden')
    case 'gone':
      return t('teamGone')
    case 'failed':
      return t('teamSaveFailed')
    case 'reload':
      return t('teamReload')
    case 'stale':
      return t('teamConflict')
    case 'members':
    case 'departments':
    case 'spaces':
    case 'name':
    case 'required':
    case 'roster':
    case undefined:
      return undefined
  }
}

export function TeamDialog({
  api,
  dialog,
}: {
  api: PlanningTeamsApi
  dialog: NonNullable<ReturnType<typeof useOpening<string | undefined>>['now']>
}) {
  const t = useMessages()
  const { value: id, number, open, onClose, onClosed, returnFocus } = dialog
  const editor = useTeamEditor(api, id, number, onClose)
  const { answer, form, pending, failure, blocked } = editor
  const [asking, setAsking] = useState(false)
  const turningOff = form?.base?.active === true && !form.draft.active
  function submit() {
    if (!form || pending || blocked || asking) return
    const problem = teamProblem(form.draft)
    if (problem) editor.reject(problem)
    else if (turningOff) setAsking(true)
    else void editor.save()
  }

  return (
    <FormDialog
      title={t(id === undefined ? 'teamNew' : 'teamEdit')}
      description={t(id === undefined ? 'teamNewHint' : 'teamEditHint')}
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      cancelLabel={t('stepCancel')}
      submitLabel={
        id === undefined
          ? t('createSubmit')
          : t(form?.review === true ? 'teamSaveChanges' : 'composerSave')
      }
      blocked={blocked}
      pending={pending ? t('memberSaving') : undefined}
      onSubmit={submit}
      error={
        errorOf(t, failure?.reason) ??
        (form?.review === true ? t('teamConflict') : undefined)
      }
    >
      {answer.state === 'loading' ? (
        <FormSkeleton label={t('placesLoading')} />
      ) : answer.state === 'failed' ? (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('teamLoadFailed')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      ) : (
        <TeamFields editor={editor} />
      )}
      {failure?.reason === 'reload' && (
        <Button
          disabled={pending}
          onClick={() => {
            void editor.reload()
          }}
        >
          {t('drawerRetry')}
        </Button>
      )}
      {turningOff && (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t('teamDeactivationTitle', { name: form.draft.name.trim() })}
          description={t('teamDeactivationHint')}
          cancelLabel={t('stepCancel')}
          confirmLabel={t('teamDeactivate')}
          blocked={blocked || pending}
          onConfirm={() => {
            setAsking(false)
            void editor.save()
          }}
        />
      )}
    </FormDialog>
  )
}
