import { useMessages } from '@aster/i18n/work-items'
import { FormDialog, Input } from '@aster/ui'
import { useState } from 'react'
import { statusOptions } from '../record/definition'
import type { RecordType } from '../record/api'
import type { ViewState } from './view'

const mostItems = 2_147_483_647

// Nothing stands for no limit.
function limitOf(text: string) {
  const digits = text.trim()
  if (digits === '') return
  const limit = /^\d+$/.test(digits) ? Number(digits) : 0
  return limit >= 1 && limit <= mostItems ? limit : 'wrong'
}

// How many items fit into each column.
export function LimitsEditor({
  type,
  draft,
  onChange,
  onClose,
}: {
  type: RecordType
  draft: ViewState
  onChange: (next: ViewState) => void
  onClose: () => void
}) {
  const t = useMessages()
  const statuses = statusOptions(type)
  const [texts, setTexts] = useState<ReadonlyMap<string, string>>(
    () =>
      new Map(
        draft.limits.map(({ statusId, limit }) => [statusId, String(limit)]),
      ),
  )
  const [checked, setChecked] = useState(false)
  function submit() {
    setChecked(true)
    // Limits of statuses that the workflow has no more stay as they are.
    const limits = draft.limits.filter(
      ({ statusId }) => !statuses.some(({ id }) => id === statusId),
    )
    for (const { id } of statuses) {
      const limit = limitOf(texts.get(id) ?? '')
      if (limit === 'wrong') return
      if (limit !== undefined) limits.push({ statusId: id, limit })
    }
    onChange({ ...draft, limits })
    onClose()
  }
  return (
    <FormDialog
      open
      title={t('boardLimits')}
      description={t('boardLimitsDetail')}
      submitLabel={t('savedDone')}
      cancelLabel={t('stepCancel')}
      onSubmit={submit}
      onOpenChange={onClose}
    >
      {statuses.map(({ id, label }) => (
        <Input
          key={id}
          label={label}
          value={texts.get(id) ?? ''}
          onChange={(text) => {
            setTexts(new Map(texts).set(id, text))
          }}
          error={
            checked && limitOf(texts.get(id) ?? '') === 'wrong'
              ? t('boardLimitWrong')
              : undefined
          }
        />
      ))}
    </FormDialog>
  )
}
