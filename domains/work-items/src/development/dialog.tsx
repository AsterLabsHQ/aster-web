import { useMessages } from '@aster/i18n/work-items'
import { useOnScreen } from '@aster/platform'
import { FormDialog, Input, Select, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import { isAddress, longestTitle, readAddress } from './address'
import {
  developmentKinds,
  newPullState,
  pullStates,
  type DevelopmentKind,
  type NewDevelopmentLink,
  type PullState,
} from './api'
import { lookOfKind, lookOfState } from './texts'

type Field = 'address' | 'title'

export function AddDevelopmentDialog({
  open,
  returnFocus,
  onAdd,
  onClose,
  onClosed,
}: {
  // Resolves to the reason when the server refuses.
  readonly onAdd: (link: NewDevelopmentLink) => Promise<string | undefined>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const isOnScreen = useOnScreen()
  const [address, setAddress] = useState('')
  // Until the person says something else, the address tells the kind and the title.
  const [ownKind, setOwnKind] = useState<DevelopmentKind>()
  const [ownTitle, setOwnTitle] = useState<string>()
  const [ownState, setOwnState] = useState<PullState>()
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  const [focus, setFocus] = useState<{ readonly field: Field }>()

  const url = address.trim()
  const found = readAddress(url)
  const kind = ownKind ?? found?.kind ?? developmentKinds[0]
  const title = ownTitle ?? found?.title ?? ''
  const name = title.trim()
  const state = ownState ?? newPullState
  const addressError = isAddress(url) ? undefined : t('developmentAddressWrong')
  const titleError =
    name === ''
      ? t('itemsRequired', { field: t('developmentTitle') })
      : Array.from(name).length > longestTitle
        ? t('textMost', { most: longestTitle })
        : undefined

  async function submit() {
    if (pending) return
    setChecked(true)
    setRefusal(undefined)
    if (addressError !== undefined) {
      setFocus({ field: 'address' })
      return
    }
    if (titleError !== undefined) {
      setFocus({ field: 'title' })
      return
    }
    setPending(true)
    const reason = await onAdd({
      kind,
      url,
      title: name,
      ...(kind === 'pull_request' && { state }),
    }).catch(() => t('recordFailed'))
    if (!isOnScreen()) return
    if (reason === undefined) {
      onClose()
      return
    }
    setPending(false)
    setRefusal(reason)
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('developmentAdd')}
      description={t('developmentAddDetail')}
      submitLabel={t('membersAddSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('membersAddPending') : undefined}
      error={refusal}
      onSubmit={() => {
        void submit()
      }}
    >
      <Input
        label={t('developmentAddress')}
        value={address}
        onChange={setAddress}
        error={checked ? addressError : undefined}
        focusRequest={focus?.field === 'address' ? focus : undefined}
      />
      <Select
        label={t('developmentKind')}
        options={developmentKinds.map((one) => ({
          value: one,
          label: t(lookOfKind(one).name),
        }))}
        value={kind}
        onValueChange={(next) => {
          setOwnKind(developmentKinds.find((one) => one === next))
        }}
      />
      <Input
        label={t('developmentTitle')}
        value={title}
        onChange={setOwnTitle}
        error={checked ? titleError : undefined}
        focusRequest={focus?.field === 'title' ? focus : undefined}
      />
      {kind === 'pull_request' && (
        <Select
          label={t('developmentState')}
          options={pullStates.map((one) => ({
            value: one,
            label: t(lookOfState(one).name),
          }))}
          value={state}
          onValueChange={(next) => {
            setOwnState(pullStates.find((one) => one === next))
          }}
        />
      )}
    </FormDialog>
  )
}
