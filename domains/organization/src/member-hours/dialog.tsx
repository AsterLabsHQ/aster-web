import { useMessages } from '@aster/i18n/member-hours'
import {
  Button,
  EmptyState,
  FormDialog,
  FormSkeleton,
  useToast,
  type ReturnFocus,
} from '@aster/ui'
import type { Member, MemberHoursApi } from './api'
import { useHoursEditor } from './data'
import { HoursFields } from './fields'

type Editor = ReturnType<typeof useHoursEditor>

function errorOf(t: ReturnType<typeof useMessages>, editor: Editor) {
  switch (editor.failure) {
    case 'invalid':
      return t('hoursInvalid')
    case 'failed':
      return t('hoursFailed')
    case 'reload':
      return t('hoursReload')
    case undefined:
      if (editor.problem?.reason === 'many') return t('hoursMany')
      if (editor.form?.review === true && !editor.unchanged)
        return t('hoursConflict')
      return undefined
  }
}

export function MemberHoursDialog({
  api,
  member,
  open,
  onClose,
  onClosed,
  returnFocus,
}: {
  readonly api: MemberHoursApi
  readonly member: Member
  readonly open: boolean
  readonly onClose: () => void
  readonly onClosed: () => void
  readonly returnFocus: ReturnFocus
}) {
  const t = useMessages()
  const { show } = useToast()
  const { id, name } = member
  function onSaved() {
    show({ tone: 'success', title: t('hoursSaved', { name }) })
    onClose()
  }
  const editor = useHoursEditor(api, id, onSaved)
  const { answer, form, pending, failure, blocked } = editor
  const matched = editor.unchanged && form?.review === true
  return (
    <FormDialog
      title={t('hoursFor', { name })}
      description={t('hoursEffect')}
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      cancelLabel={t(matched ? 'close' : 'stepCancel')}
      submitLabel={t(
        form?.review === true ? 'hoursSaveChanges' : 'composerSave',
      )}
      blocked={blocked}
      pending={pending ? t('memberSaving') : undefined}
      error={errorOf(t, editor)}
      done={matched ? t('hoursMatched') : undefined}
      onSubmit={() => {
        void editor.save()
      }}
    >
      {answer.state === 'loading' ? (
        <FormSkeleton label={t('placesLoading')} />
      ) : answer.state === 'failed' ? (
        <EmptyState
          alert
          icon="CircleAlert"
          title={t('hoursLoadFailed')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      ) : form ? (
        <HoursFields editor={editor} form={form} />
      ) : (
        <EmptyState alert icon="User" title={t('hoursGone')} />
      )}
      {failure === 'reload' && (
        <Button
          disabled={pending}
          onClick={() => {
            void editor.reload()
          }}
        >
          {t('drawerRetry')}
        </Button>
      )}
    </FormDialog>
  )
}
