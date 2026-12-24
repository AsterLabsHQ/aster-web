import { useMessages } from '@aster/i18n'
import { useKept } from '@aster/platform'
import { FormDialog, Input, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import {
  spacesReading,
  type PlaceRefusal,
  type Space,
  type SpacesApi,
} from '../data/places'

const maxNameLength = 120

type NewSpaceProps = {
  readonly api: SpacesApi
  readonly open: boolean
  readonly onClose: () => void
  readonly onCreated: (space: Space) => void
} & Pick<FormDialogProps, 'returnFocus'>

export function NewSpaceDialog({
  api,
  open,
  onClose,
  onCreated,
  returnFocus,
}: NewSpaceProps) {
  const t = useMessages()
  const spaces = useKept(spacesReading(api))
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [request, setRequest] = useState<
    'idle' | 'pending' | 'done' | { readonly refusal: string }
  >('idle')
  if (open && request === 'done') {
    // Keep what was typed while the dialog fades out; the next opening starts empty.
    setName('')
    setTried(false)
    setFocus(undefined)
    setRequest('idle')
  }
  function validate(value: string) {
    const trimmed = value.trim()
    if (trimmed === '') return t('spaceNewNameRequired')
    if (trimmed.length > maxNameLength)
      return t('textMost', { most: maxNameLength })
    return undefined
  }
  function refusalText(refusal: PlaceRefusal) {
    switch (refusal) {
      case 'forbidden':
        return t('spaceNewForbidden')
      case 'invalid':
        return t('recordInvalid')
      case 'gone':
        return t('placeGone')
      case 'failed':
        return t('recordFailed')
    }
  }
  async function submit() {
    setTried(true)
    if (validate(name) !== undefined) {
      setFocus({})
      return
    }
    setRequest('pending')
    const result = await api.createSpace(name.trim())
    if (typeof result === 'string') {
      setRequest({ refusal: refusalText(result) })
      return
    }
    await spaces.refresh()
    setRequest('done')
    onCreated(result)
    onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={() => {
        if (typeof request === 'object') setRequest('idle')
        onClose()
      }}
      returnFocus={returnFocus}
      title={t('spaceNew')}
      description={t('spaceNewDetail')}
      submitLabel={t('createSubmit')}
      cancelLabel={t('stepCancel')}
      pending={request === 'pending' ? t('createPending') : undefined}
      error={
        request === 'pending' || typeof request !== 'object'
          ? undefined
          : request.refusal
      }
      onSubmit={() => {
        void submit()
      }}
    >
      <Input
        label={t('spaceNewName')}
        value={name}
        disabled={request === 'pending'}
        onChange={setName}
        error={tried ? validate(name) : undefined}
        focusRequest={focus}
      />
    </FormDialog>
  )
}
