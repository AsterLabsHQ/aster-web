import { useMessages } from '@aster/i18n/project-settings'
import { Button, Description, IconButton } from '@aster/ui'
import { Fragment, useState } from 'react'
import type { Condition, Field } from '../api'
import { answersOf } from '../forms/asked'
import { ConditionEditor } from '../forms/condition'
import { conditionOn } from '../forms/needs'
import { mostConditions, unusedFields } from './selection'

export function RuleConditions({
  name,
  fields,
  conditions,
  disabled,
  onChange,
}: {
  readonly name: string
  readonly fields: readonly Field[]
  readonly conditions: readonly Condition[]
  readonly disabled: boolean
  readonly onChange: (conditions: readonly Condition[]) => void
}) {
  const t = useMessages()
  const [focus, setFocus] = useState<{ id?: string }>()
  const first = conditionOn(unusedFields(fields, conditions).at(0))
  const flags = { yes: t('itemsYes'), no: t('itemsNo') }
  function row(condition: Condition, index: number) {
    const label = t('workflowCondition', { name, number: index + 1 })
    return (
      <Fragment key={condition.fieldId}>
        <div className="flex w-full min-w-0 items-center gap-2">
          <ConditionEditor
            name={label}
            fieldLabel={t('workflowRuleField', { name: label })}
            answerLabel={t('workflowRuleValue', { name: label })}
            condition={condition}
            fields={unusedFields(fields, conditions, condition)}
            answersOf={(field) => answersOf(field, flags)}
            focusRequest={focus?.id === condition.fieldId ? focus : undefined}
            disabled={disabled}
            onChange={(next) => {
              onChange(conditions.with(index, { ...condition, ...next }))
              if (condition.fieldId !== next.fieldId)
                setFocus({ id: next.fieldId })
            }}
          />
          <IconButton
            icon="X"
            label={t('optionRemove', { name: label })}
            disabled={disabled}
            onClick={() => {
              const rest = conditions.toSpliced(index, 1)
              const next = rest.at(index) ?? rest.at(-1)
              setFocus(next ? { id: next.fieldId } : {})
              onChange(rest)
            }}
          />
        </div>
      </Fragment>
    )
  }
  return (
    <>
      {conditions.map(row)}
      {fields.length === 0 && (
        <Description>{t('workflowRuleNoFields')}</Description>
      )}
      <div className="flex">
        <Button
          size="sm"
          icon="Plus"
          disabled={disabled || !first || conditions.length >= mostConditions}
          keepsFocus
          focusRequest={focus?.id === undefined ? focus : undefined}
          onClick={() => {
            if (first) {
              onChange([...conditions, first])
              setFocus({ id: first.fieldId })
            }
          }}
        >
          {t('workflowRuleAddCondition')}
        </Button>
      </div>
    </>
  )
}
