import { useMessages } from '@aster/i18n/work-items'
import {
  FormDialog,
  FormSkeleton,
  Select,
  type FormDialogProps,
} from '@aster/ui'
import type { RecordPlace } from '../record/api'
import type { SprintsApi } from './api'
import { useLeaving } from './use-leaving'

// Takes what is not finished to another sprint, or out of all of them.
export function MoveUnfinishedDialog({
  api,
  place,
  open,
  onMoved,
  onClose,
  onClosed,
  returnFocus,
}: {
  readonly api: SprintsApi
  readonly place: RecordPlace
  readonly onMoved: () => Promise<void>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const leaving = useLeaving(api, place, { onMoved, onDone: onClose })
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('sprintMoveTitle')}
      description={
        leaving.ready
          ? t('sprintMoveDetail', { count: leaving.unfinished })
          : t('sprintMoveReading')
      }
      submitLabel={t('sprintMoveSubmit')}
      cancelLabel={t('stepCancel')}
      pending={leaving.pending ? t('sprintMoving') : undefined}
      blocked={!leaving.ready}
      error={leaving.error}
      onSubmit={() => {
        void leaving.move()
      }}
    >
      {leaving.loading ? (
        <FormSkeleton single label={t('placesLoading')} />
      ) : (
        leaving.ready && (
          <Select
            label={t('sprintTarget')}
            value={leaving.target}
            disabled={leaving.pending}
            options={leaving.options}
            onValueChange={leaving.setTarget}
          />
        )
      )}
    </FormDialog>
  )
}
