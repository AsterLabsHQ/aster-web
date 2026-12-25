import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect, Select } from '@aster/ui'
import { useState } from 'react'
import type { Field, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { kindOf } from '../fields/kinds'
import { OrderedEditor, type EntryControls } from '../ordered-editor'
import { ConditionEditor } from './condition'
import { answersOf, deciders, isNeeded, type Asked } from './form'
import { allNeeds, firstCondition, needOf, needText } from './needs'

// The fields that a new item asks for, in their order, and which of them it needs.
export function AskedFields({
  type,
  fields,
  asked,
  error,
  disabled,
  onChange,
}: {
  readonly type: ItemType
  // Those that a person can fill in.
  readonly fields: readonly Field[]
  readonly asked: readonly Asked[]
  readonly error: string | undefined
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
      error={error}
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

function AskedRow({
  controls: { item, name, focusRequest, onChange },
  type,
  fields,
  disabled,
}: {
  readonly controls: EntryControls<Asked>
  readonly type: ItemType
  readonly fields: readonly Field[]
  readonly disabled: boolean
}) {
  const t = useMessages()
  const flags = { yes: t('itemsYes'), no: t('itemsNo') }
  const always = isNeeded(type, item.id)
  const { need, condition } = item
  // Without a field that could decide, there is no condition to choose.
  const needs = allNeeds.filter(
    (one) => one !== 'condition' || one === need || fields.length > 0,
  )
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex w-full min-w-0 items-center gap-2">
        <div className="w-full min-w-0">{name}</div>
        <div className="w-full min-w-0">
          <Select
            label={t('needFor', { name })}
            labelHidden
            size="md"
            disabled={disabled || always}
            options={needs.map((one) => ({
              value: one,
              label: t(needText(one)),
            }))}
            value={always ? needOf(true) : need}
            focusRequest={focusRequest}
            onValueChange={(value) => {
              const next = allNeeds.find((one) => one === value)
              if (next)
                onChange({
                  id: item.id,
                  need: next,
                  ...(next === 'condition' &&
                    firstCondition(condition, fields)),
                })
            }}
          />
        </div>
      </div>
      {need === 'condition' && (
        <ConditionEditor
          name={name}
          condition={condition}
          fields={fields}
          answersOf={(field) => answersOf(field, flags)}
          disabled={disabled}
          onChange={(next) => {
            onChange({ ...item, condition: next })
          }}
        />
      )}
    </div>
  )
}
