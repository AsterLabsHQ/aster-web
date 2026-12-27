import { useMessages } from '@aster/i18n/work-items'
import { Checkbox, FormDialog, Input } from '@aster/ui'
import type { CommandDialogProps } from '../record/commands'
import { useCopy } from './use-copy'

export function CopyDialog({ context }: { context: CommandDialogProps }) {
  const t = useMessages()
  const { dialog } = context
  const copy = useCopy(context)
  return (
    <FormDialog
      open={dialog.open}
      returnFocus={dialog.returnFocus}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      title={t('duplicateTitle')}
      description={t('duplicateDetail')}
      submitLabel={t('duplicateTitle')}
      cancelLabel={t('stepCancel')}
      pending={copy.pending ? t('gridSaving') : undefined}
      blocked={copy.blocked}
      error={copy.error}
      onSubmit={() => {
        void copy.submit()
      }}
    >
      <Input
        label={copy.title.label}
        value={copy.title.value}
        onChange={copy.title.onChange}
        error={copy.title.error}
        focusRequest={copy.title.focusRequest}
      />
      <Checkbox
        label={t('duplicateSubtasks')}
        checked={copy.includeSubtasks}
        disabled={copy.pending}
        onCheckedChange={copy.setIncludeSubtasks}
      />
    </FormDialog>
  )
}
