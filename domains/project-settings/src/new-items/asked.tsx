import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect } from '@aster/ui'
import { useState } from 'react'
import type { Field, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { kindOf } from '../fields/kinds'
import { deciders, isNeeded, type Asked } from '../forms/asked'
import { AskedRow } from '../forms/asked-row'
import { allNeeds } from '../forms/needs'
import { OrderedEditor } from '../ordered-editor'

// The fields that a new item asks for, in their order, and which of them it needs.
export function AskedFields({
  type,
  fields,
  asked,
  disabled,
  onChange,
}: {
  readonly type: ItemType
  // Those that a person can fill in.
  readonly fields: readonly Field[]
  readonly asked: readonly Asked[]
  readonly disabled: boolean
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
      isFixed={({ id }) => isNeeded(type, id)}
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
        labels={labels}
        focusRequest={focus}
        onValueChange={(choice) => {
          if (choice) onChange([...asked, { id: choice.id, need: allNeeds[0] }])
        }}
      />
    </OrderedEditor>
  )
}
