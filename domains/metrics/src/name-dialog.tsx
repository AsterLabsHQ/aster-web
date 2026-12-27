import { useMessages } from '@aster/i18n/metrics'
import {
  Button,
  Description,
  FormDialog,
  Input,
  type ReturnFocus,
} from '@aster/ui'
import { useState } from 'react'
import type { MetricBoard, MetricFailure } from './data/api'
import { nameIssue } from './name'
import { useReason } from './reasons'

export type Opening = {
  open: boolean
  returnFocus: ReturnFocus
  onClose: () => void
  onClosed: () => void
}

export function NameDialog({
  opening,
  title,
  description,
  submit,
  board,
  save,
}: {
  opening: Opening
  title: string
  description: string
  submit: string
  board?: MetricBoard
  save: (
    name: string,
    base: MetricBoard | undefined,
  ) => Promise<MetricFailure | MetricBoard | true | undefined>
}) {
  const t = useMessages()
  const reason = useReason()
  const [value, setValue] = useState(board?.name ?? '')
  const [base, setBase] = useState(board)
  const [changed, setChanged] = useState<MetricBoard>()
  const [busy, setBusy] = useState(false)
  const [focus, request] = useState<object>()
  const [failure, setFailure] = useState<MetricFailure>()
  const issue = nameIssue(value)
  function send() {
    if (issue) {
      request({})
      return
    }
    setBusy(true)
    setFailure(undefined)
    void save(value.trim(), base).then((result) => {
      setBusy(false)
      if (result === true) opening.onClose()
      else if (typeof result === 'string') setFailure(result)
      else if (result) setChanged(result)
    })
  }
  return (
    <FormDialog
      open={opening.open}
      returnFocus={opening.returnFocus}
      onOpenChange={opening.onClose}
      onClosed={opening.onClosed}
      title={title}
      description={description}
      submitLabel={submit}
      cancelLabel={t('stepCancel')}
      blocked={changed !== undefined}
      pending={busy ? t('memberSaving') : undefined}
      error={failure ? reason(failure) : undefined}
      onSubmit={send}
    >
      <Input
        label={t('mbName')}
        value={value}
        onChange={setValue}
        focusRequest={focus}
        error={
          focus && issue
            ? issue === 'long'
              ? t('textMost', { most: 120 })
              : t('placeNameRequired')
            : undefined
        }
      />
      {changed && (
        <>
          <Description>{t('mbSavedFirst', { name: changed.name })}</Description>
          <Button
            variant="secondary"
            onClick={() => {
              setBase(changed)
              setChanged(undefined)
              request({})
            }}
          >
            {t('mbKeep')}
          </Button>
        </>
      )}
    </FormDialog>
  )
}
