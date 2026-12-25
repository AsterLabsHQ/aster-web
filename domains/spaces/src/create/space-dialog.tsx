import { useMessages } from '@aster/i18n/spaces'
import { useKept, useOnScreen, useSendKey } from '@aster/platform'
import { FormDialog, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import {
  spacesReading,
  type PlaceRefusal,
  type Space,
  type SpacesApi,
} from '../data/places'
import { NameField, useName } from '../name-field'

type NewSpaceProps = {
  readonly api: SpacesApi
  readonly onClose: () => void
  readonly onCreated: (space: Space) => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>

export function NewSpaceDialog({
  api,
  open,
  onClose,
  onClosed,
  onCreated,
  returnFocus,
}: NewSpaceProps) {
  const t = useMessages()
  const spaces = useKept(spacesReading(api))
  const isOnScreen = useOnScreen()
  const [text, setText] = useState('')
  const name = useName(text)
  const [pending, setPending] = useState(false)
  // Trying again never creates two spaces.
  const { keyFor } = useSendKey(api.newKey)
  const [refusal, setRefusal] = useState<PlaceRefusal>()
  function refusalText(reason: PlaceRefusal) {
    switch (reason) {
      case 'forbidden':
        return t('spaceNewForbidden')
      case 'invalid':
        return t('recordInvalid')
      case 'gone':
      case 'failed':
        return t('recordFailed')
    }
  }
  async function create() {
    setPending(true)
    setRefusal(undefined)
    const result = await api.createSpace(keyFor(name.name), name.name)
    if (typeof result === 'string') {
      setRefusal(result)
      setPending(false)
      return
    }
    // The next page needs it, also when the list cannot be read right now.
    spaces.change((all) => [
      ...all.filter(({ id }) => id !== result.id),
      result,
    ])
    void spaces.refresh()
    if (!isOnScreen()) return
    onCreated(result)
    onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('spaceNew')}
      description={t('spaceNewDetail')}
      submitLabel={t('createSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('createPending') : undefined}
      error={refusal && refusalText(refusal)}
      onSubmit={() => {
        if (name.check()) void create()
      }}
    >
      <NameField
        name={name}
        onChange={(next) => {
          setText(next)
          setRefusal(undefined)
        }}
      />
    </FormDialog>
  )
}
