import { useMessages } from '@aster/i18n/item-workflow'
import { ConfirmDialog, type ConfirmDialogProps } from '@aster/ui'

export function TipConfirmation({
  name,
  description,
  confirmLabel,
  open,
  onOpenChange,
  onClosed,
  returnFocus,
  onConfirm,
  pending,
  blocked = false,
  error,
}: Omit<ConfirmDialogProps, 'title' | 'cancelLabel' | 'tone'> & {
  readonly name: string
}) {
  const t = useMessages()
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('nodeCompleteQuestion', { name })}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={t('stepCancel')}
      pending={pending}
      blocked={blocked}
      error={error}
      onConfirm={onConfirm}
    />
  )
}
