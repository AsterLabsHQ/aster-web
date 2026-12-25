import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  FormDialog,
  FormSkeleton,
  useToast,
  type FormDialogProps,
} from '@aster/ui'
import type { Change, Preview } from '../api'
import { refusalText } from '../refusal-text'
import { changeLook, issueText } from './texts'
import type { Publication } from './use-publication'

function Changes({
  preview: { changes, affectedTypes },
}: {
  readonly preview: Preview
}) {
  const t = useMessages()
  const counts = new Map(
    affectedTypes.map(({ typeId, count }) => [typeId, count]),
  )
  function rowOf(change: Change) {
    const { kind, id, name } = change
    const { icon, text } = changeLook(t, change)
    const count = kind === 'type' ? counts.get(id) : undefined
    return {
      id: kind + ' ' + id,
      name,
      icon,
      meta: text,
      detail: count === undefined ? undefined : t('changeAffects', { count }),
    }
  }
  return (
    <ActionList
      label={t('changes')}
      title={t('changes')}
      level={3}
      rows={changes.map(rowOf)}
    />
  )
}

function Issues({ issues }: { readonly issues: Preview['issues'] }) {
  const t = useMessages()
  return (
    <ActionList
      label={t('issues')}
      title={t('issues')}
      level={3}
      rows={issues.map((issue, index) => ({
        id: String(index),
        name: issue.place ?? t('issueWhole'),
        error: issueText(t, issue),
      }))}
    />
  )
}

// Shows what publishing would do, and publishes exactly that.
export function PublishDialog({
  publication: { preview, step, refusal, look, publish },
  open,
  returnFocus,
  onClose,
  onClosed,
}: {
  readonly publication: Publication
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const { show } = useToast()
  const hash = preview?.hash
  const looking = step === 'looking'
  async function send() {
    if (hash === undefined) return look()
    if (!(await publish(hash))) return
    show({ tone: 'success', title: t('published') })
    onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('publishTitle')}
      description={t('publishDetail')}
      submitLabel={preview || looking ? t('publish') : t('drawerRetry')}
      cancelLabel={t('stepCancel')}
      blocked={looking || (preview !== undefined && hash === undefined)}
      pending={step === 'publishing' ? t('publishing') : undefined}
      error={refusal && refusalText(t, refusal)}
      onSubmit={() => {
        void send()
      }}
    >
      {preview ? (
        <>
          {preview.issues.length > 0 && <Issues issues={preview.issues} />}
          <Changes preview={preview} />
        </>
      ) : (
        looking && <FormSkeleton label={t('placesLoading')} />
      )}
    </FormDialog>
  )
}
