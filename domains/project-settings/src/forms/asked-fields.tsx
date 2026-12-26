import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect } from '@aster/ui'
import { useState } from 'react'
import type { Field, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { kindOf } from '../fields/kinds'
import { deciders, firstAsked, hasNeedChoice, type Asked } from './asked'
import { AskedRow } from './asked-row'
import { OrderedEditor } from '../ordered-editor'

// The fields that a form asks for, in their order, and which of them it needs.
export function AskedFields({
  type,
  fields,
  asked,
  isFixed,
  disabled,
  error,
  onChange,
}: {
  readonly type: ItemType
  // Those that a person can fill in.
  readonly fields: readonly Field[]
  readonly asked: readonly Asked[]
  // The form cannot do without it.
  readonly isFixed?: (fieldId: string) => boolean
  readonly disabled: boolean
  readonly error?: string | undefined
  readonly onChange: (asked: readonly Asked[]) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const [focus, setFocus] = useState<object>()
  const rest = fields.filter(
    (field) => !asked.some(({ id }) => id === field.id),
  )
  return (
    <OrderedEditor
      label={t('askedFields')}
      disabled={disabled}
      items={asked}
      nameOf={({ id }) => fields.find((field) => field.id === id)?.name ?? id}
      isFixed={({ id }) => isFixed?.(id) === true}
      canFocusItem={({ id }) =>
        hasNeedChoice(
          type,
          fields.find((field) => field.id === id),
          id,
        )
      }
      onChange={onChange}
      onEmpty={() => {
        setFocus({})
      }}
      renderItem={(controls) => (
        <AskedRow
          controls={controls}
          type={type}
          field={fields.find(({ id }) => id === controls.item.id)}
          // A decider has to be there for the person who fills in the form.
          fields={deciders(fields, type, asked, controls.item.id)}
          disabled={disabled}
        />
      )}
    >
      <SearchSelect
        label={t('askedAdd')}
        labelHidden
        placeholder={t('askedAdd')}
        items={rest.map(({ id, name, kind }) =>
          choiceOf(id, name, kindOf(kind).icon),
        )}
        value={null}
        disabled={disabled || rest.length === 0}
        error={error}
        labels={labels}
        focusRequest={focus}
        onValueChange={(choice) => {
          if (choice) onChange([...asked, firstAsked(type, choice.id)])
        }}
      />
    </OrderedEditor>
  )
}
