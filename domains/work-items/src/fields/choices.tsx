import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { SearchSelect, type Choice } from '@aster/ui'
import { useState } from 'react'
import { usePickerLabels } from '../picker-labels'
import type { WorkItemValue } from '../types'
import { idsValue } from '../values'
import type { FieldControlProps, FieldEditorProps, Translate } from './kind'

export function toChoice(choice: GridOptionChoice): Choice {
  return { kind: 'option', ...choice }
}

export const flagsOf = (t: Translate) =>
  ({
    on: { id: 'on', label: t('itemsYes'), hue: 'green' },
    off: { id: 'off', label: t('itemsNo'), hue: 'gray' },
  }) as const satisfies Record<string, GridOptionChoice>

// Several choices of one field, in its place. Closing saves them, as in a table cell.
export function useDraft(
  value: readonly Choice[],
  {
    field: { name, required },
    onChange,
    onClose,
  }: Pick<FieldEditorProps, 'field' | 'onChange' | 'onClose'>,
) {
  const t = useMessages()
  const [before] = useState(value)
  const [draft, setDraft] = useState(value)
  const missing = required === true && draft.length === 0
  return {
    value: draft,
    error: missing ? t('itemsRequired', { field: name }) : undefined,
    onValueChange: (next: readonly Choice[]) => {
      setDraft([...next])
    },
    onOpenChange: (open: boolean) => {
      if (open) return
      if (
        !missing &&
        (draft.length !== before.length ||
          before.some(({ id }) => draft.every((one) => one.id !== id)))
      )
        onChange(idsValue(draft.map(({ id }) => id)))
      onClose()
    },
  }
}

// One of a few choices, in the place of the value.
export function ChoiceEditor({
  label,
  allowClear,
  choices,
  value,
  onChange,
  onClose,
}: {
  label: string
  allowClear: boolean
  choices: readonly GridOptionChoice[]
  value: string | undefined
  onChange: (id: string | undefined) => void
  onClose: () => void
}) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const items = choices.map(toChoice)
  return (
    <SearchSelect
      defaultOpen
      restoreFocus={false}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={labels}
      value={items.find(({ id }) => id === value) ?? null}
      onValueChange={(choice) => {
        if ((choice || allowClear) && choice?.id !== value) onChange(choice?.id)
      }}
      allowClear={allowClear}
    />
  )
}

// One of a few choices, in a form.
export function ChoiceControl({
  props: { field, label, error, focusRequest, onChange },
  choices,
  value,
  choose,
}: {
  props: FieldControlProps
  choices: readonly GridOptionChoice[]
  value: string | undefined
  choose: (id: string) => WorkItemValue | undefined
}) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const items = choices.map(toChoice)
  return (
    <SearchSelect
      label={label}
      error={error}
      focusRequest={focusRequest}
      placeholder={t('formEmpty')}
      allowClear={field.required !== true}
      items={items}
      labels={labels}
      value={items.find(({ id }) => id === value) ?? null}
      onValueChange={(choice) => {
        onChange(choice ? choose(choice.id) : undefined)
      }}
    />
  )
}
