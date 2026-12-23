import { Button } from '@aster/ui'
import type { ComposerLabels } from './types'

export function CorrectionActions({
  labels,
  disabled,
  onCancel,
  onSave,
}: {
  readonly labels: ComposerLabels
  readonly disabled: boolean
  readonly onCancel: () => void
  readonly onSave?: () => void
}) {
  return (
    <>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {labels.cancel}
      </Button>
      <Button variant="primary" size="sm" disabled={disabled} onClick={onSave}>
        {labels.save}
      </Button>
    </>
  )
}
