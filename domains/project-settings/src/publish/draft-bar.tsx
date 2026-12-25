import { useMessages } from '@aster/i18n/project-settings'
import {
  Button,
  ConfirmDialog,
  NoticeBar,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { ProjectSettings, Refusal } from '../api'
import { isChanged } from '../changes'
import { refusalText } from '../refusal-text'
import type { SettingsActions } from '../use-settings'
import { PublishDialog } from './dialog'
import { usePublication } from './use-publication'

type Opened = Pick<FormDialogProps, 'open' | 'returnFocus'>

// Says that the draft differs from what the project uses, and lets a person publish it or
// give it up.
export function DraftBar({
  settings: { published, draft },
  actions,
}: {
  readonly settings: ProjectSettings
  readonly actions: Pick<SettingsActions, 'restore' | 'preview' | 'publish'>
}) {
  const t = useMessages()
  const publication = usePublication(actions)
  const [publishing, setPublishing] = useState<Opened>()
  const [discarding, setDiscarding] = useState<Opened>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const changed = isChanged(published.definition, draft.definition)
  async function discard() {
    setPending(true)
    setRefusal(undefined)
    const result = await actions.restore(published.revision)
    setPending(false)
    if (typeof result === 'string') setRefusal(result)
    else setDiscarding((now) => now && { ...now, open: false })
  }
  return (
    <>
      {changed && (
        <NoticeBar
          label={t('draft')}
          icon="Pencil"
          text={t('draft')}
          detail={t('draftDetail')}
        >
          <Button
            variant="ghost"
            onClick={({ currentTarget }) => {
              setRefusal(undefined)
              setDiscarding({
                open: true,
                returnFocus: { current: currentTarget },
              })
            }}
          >
            {t('draftDiscard')}
          </Button>
          <Button
            variant="primary"
            onClick={({ currentTarget }) => {
              setPublishing({
                open: true,
                returnFocus: { current: currentTarget },
              })
              void publication.look()
            }}
          >
            {t('draftReview')}
          </Button>
        </NoticeBar>
      )}
      {publishing && (
        <PublishDialog
          publication={publication}
          open={publishing.open}
          returnFocus={publishing.returnFocus}
          onClose={() => {
            setPublishing({ ...publishing, open: false })
          }}
          onClosed={() => {
            setPublishing(undefined)
          }}
        />
      )}
      {discarding && (
        <ConfirmDialog
          tone="destructive"
          open={discarding.open}
          returnFocus={discarding.returnFocus}
          onOpenChange={() => {
            setDiscarding({ ...discarding, open: false })
          }}
          title={t('draftDiscardTitle')}
          description={t('draftDiscardDetail')}
          confirmLabel={t('draftDiscard')}
          cancelLabel={t('stepCancel')}
          pending={pending ? t('memberSaving') : undefined}
          error={refusal && refusalText(t, refusal)}
          onConfirm={() => {
            void discard()
          }}
          onClosed={() => {
            setDiscarding(undefined)
          }}
        />
      )}
    </>
  )
}
