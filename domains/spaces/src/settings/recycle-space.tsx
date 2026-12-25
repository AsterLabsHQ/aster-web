import { useMessages } from '@aster/i18n/spaces'
import { useOnScreen, useRefresh } from '@aster/platform'
import {
  Block,
  Button,
  FormDialog,
  Input,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { RecycleBinApi, RecycleRefusal } from '../data/recycle-bin'
import type { Places } from '../places'
import { recycleRefusalText } from '../recycle-texts'
import { useRecycled } from '../use-recycled'

type Subject = {
  readonly places: Places
  readonly api: RecycleBinApi
  readonly spaceId: string
  // As it is now, which the server compares with what is typed.
  readonly spaceName: string
}

function RecycleSpaceDialog({
  places,
  api,
  spaceId,
  spaceName,
  open,
  returnFocus,
  onClose,
  onClosed,
}: {
  readonly onClose: () => void
} & Subject &
  Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const { announceMoved, announceNotMoved } = useRecycled(places.api)
  const [typed, setTyped] = useState('')
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<RecycleRefusal>()
  const mismatch = typed.trim() !== spaceName
  const wrongName = tried && mismatch
  // The field says it already when the new name of the space has come.
  const shown = refusal === 'nameMismatch' && wrongName ? undefined : refusal
  async function confirm() {
    setPending(true)
    setRefusal(undefined)
    const result = await api.recycleSpace(spaceId, spaceName)
    if (typeof result === 'string') {
      if (!isOnScreen()) announceNotMoved(spaceName, result)
      setRefusal(result)
      setPending(false)
      if (
        result === 'nameMismatch' ||
        result === 'forbidden' ||
        result === 'gone'
      )
        void refresh()
      return
    }
    announceMoved(result, {
      restore: () => api.restoreSpace(result.id, result.revision),
      open: (item) => {
        places.links.space(item.id).onFollow()
      },
    })
    if (!isOnScreen()) return
    onClose()
    places.links.spaces.onFollow()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      tone="destructive"
      title={t('recycleSpaceTitle', { name: spaceName })}
      description={t('recycleSpaceConfirm', { name: spaceName })}
      submitLabel={t('recycleMove')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('recycleMoving') : undefined}
      error={shown && recycleRefusalText(t, shown)}
      onSubmit={() => {
        setTried(true)
        if (mismatch) {
          setFocus({})
          return
        }
        void confirm()
      }}
    >
      <Input
        label={t('placeName')}
        value={typed}
        onChange={(next) => {
          setTyped(next)
          setRefusal(undefined)
        }}
        error={wrongName ? t('recycleNameMismatch') : undefined}
        focusRequest={focus}
      />
    </FormDialog>
  )
}

export function RecycleSpace(space: Subject) {
  const t = useMessages()
  const [dialog, setDialog] =
    useState<Pick<FormDialogProps, 'open' | 'returnFocus'>>()
  return (
    <Block title={t('recycleMove')} description={t('recycleSpaceHint')}>
      <div className="flex">
        <Button
          variant="destructive"
          onClick={({ currentTarget }) => {
            setDialog({ open: true, returnFocus: { current: currentTarget } })
          }}
        >
          {t('recycleMove')}
        </Button>
      </div>
      {dialog && (
        <RecycleSpaceDialog
          places={space.places}
          api={space.api}
          spaceId={space.spaceId}
          spaceName={space.spaceName}
          open={dialog.open}
          returnFocus={dialog.returnFocus}
          onClose={() => {
            setDialog({ ...dialog, open: false })
          }}
          onClosed={() => {
            setDialog(undefined)
          }}
        />
      )}
    </Block>
  )
}
