import { useMessages } from '@aster/i18n/record-files'
import { Button, ConfirmDialog, FormDialog } from '@aster/ui'
import type { ListCommandContext } from '../records/command-context'
import { useListLabels } from '../records/use-list-labels'
import { Check } from './check'
import { Columns } from './columns'
import { FileStep } from './file'
import { applyInput, previewCount } from './model'
import { Progress } from './progress'
import { reason } from './text'
import { useImport } from './use-import'

export function ImportDialog({
  context,
}: {
  readonly context: ListCommandContext
}) {
  const t = useMessages()
  const { importTitle } = useListLabels()
  const state = useImport(context)
  const { session, preview, step, pending, error } = state
  const labels = {
    file: t('importStep', { step: 1, name: t('importFile') }),
    columns: t('importStep', { step: 2, name: t('importColumns') }),
    check: t('importStep', { step: 3, name: t('importCheck') }),
    progress: session?.fileName ?? importTitle,
  }
  const submit = {
    file: t('importNext'),
    columns: t('importCheck'),
    check: t('importApply', {
      count: session && preview ? previewCount(session.mode, preview) : 0,
    }),
    progress: t('close'),
  }
  const blocked =
    step === 'file'
      ? state.file.blocked
      : step === 'check' &&
        (!session || !preview || !applyInput(session, preview))
  return (
    <FormDialog
      open={context.open}
      onOpenChange={state.close}
      onClosed={context.onClosed}
      title={importTitle}
      description={labels[step]}
      returnFocus={context.returnFocus}
      submitLabel={submit[step]}
      cancelLabel={step === 'progress' ? undefined : t('close')}
      onSubmit={state.submit}
      pending={pending ? t('importPending') : undefined}
      blocked={blocked}
      beside={
        (step === 'columns' || step === 'check') && (
          <Button disabled={pending} onClick={state.back}>
            {t('importBack')}
          </Button>
        )
      }
      error={error !== undefined ? t(reason(error)) : undefined}
    >
      {state.cancelFailed && (
        <Button onClick={context.onClose}>{t('importLeave')}</Button>
      )}
      {step === 'file' && <FileStep context={context} state={state} />}
      {step === 'columns' && session && (
        <Columns state={state} context={context} session={session} />
      )}
      {step === 'check' && session && preview && (
        <Check state={state} mode={session.mode} preview={preview} />
      )}
      {step === 'progress' && session && (
        <Progress api={context.api.imports} state={state} session={session} />
      )}
      <ConfirmDialog
        open={!!state.discard}
        onOpenChange={state.cancelDiscard}
        title={t('importDiscard')}
        description={t('importDiscardHint')}
        tone="destructive"
        confirmLabel={t('importDiscardAction')}
        cancelLabel={t('importStay')}
        onConfirm={state.confirmDiscard}
      />
    </FormDialog>
  )
}
