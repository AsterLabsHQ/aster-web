import { useMessages } from '@aster/i18n/project-settings'
import { Select } from '@aster/ui'
import type { Field, ItemType } from '../api'
import { isComputed } from '../fields/kinds'
import type { EntryControls } from '../ordered-editor'
import { answersOf, isNeeded, type Asked } from './asked'
import { ConditionEditor } from './condition'
import { allNeeds, firstCondition, needOf, needText } from './needs'

// A field of a form, and when it is required.
export function AskedRow({
  controls: { item, name, focusRequest, onChange },
  type,
  field,
  fields,
  disabled,
}: {
  readonly controls: EntryControls<Asked>
  readonly type: ItemType
  readonly field: Field | undefined
  // Those that can decide whether it is required.
  readonly fields: readonly Field[]
  readonly disabled: boolean
}) {
  const t = useMessages()
  const flags = { yes: t('itemsYes'), no: t('itemsNo') }
  const always = isNeeded(type, item.id)
  const { need, condition } = item
  const computed = field !== undefined && isComputed(field)
  // Without a field that could decide, there is no condition to choose.
  const needs = allNeeds.filter(
    (one) => one !== 'condition' || one === need || fields.length > 0,
  )
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex w-full min-w-0 items-center gap-2">
        <div className="w-full min-w-0">{name}</div>
        {!computed && (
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
              focusRequest={always ? undefined : focusRequest}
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
        )}
      </div>
      {!always && need === 'condition' && (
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
