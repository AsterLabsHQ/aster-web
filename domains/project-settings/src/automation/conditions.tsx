import { useMessages, type Message } from '@aster/i18n/automation'
import { Button, FormGroup, IconButton, SearchSelect, Select } from '@aster/ui'
import { useState } from 'react'
import type { Field } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { stringsOf } from '../defaults/values'
import { kindOf } from '../fields/kinds'
import { Members } from './members'
import type { Condition, Context } from './port'
import {
  comparisonValue,
  comparisonsOf,
  limitOf,
  operand,
  operandField,
  operatorOf,
  stopTargets,
  targetOf,
  targets,
  type Comparison,
} from './predicates'
import { ValueInput } from './value-input'

const labels: Record<Comparison, Message> = {
  eq: 'compareIs',
  ne: 'compareIsNot',
  gt: 'compareGreater',
  lt: 'compareLess',
  contains: 'compareContains',
  any_of: 'compareAny',
  none_of: 'compareNone',
  is_empty: 'compareEmpty',
  is_set: 'compareSet',
}

const properties: Record<NonNullable<Condition['property']>, Message> = {
  type: 'compareType',
  status: 'compareStatus',
  assignee: 'compareAssignee',
  due_date: 'compareDue',
}

type Common = {
  readonly context: Context
  readonly disabled: boolean
  readonly showErrors: boolean
}

function Operand({
  field,
  context,
  raw,
  disabled,
  showErrors,
  onChange,
}: Common & {
  readonly field: Field
  readonly raw: Condition['value']
  readonly onChange: (value: Condition['value']) => void
}) {
  const t = useMessages()
  const label = t('compareValue')
  const list = stringsOf(raw)
  const limit = limitOf(field)
  if (field.kind === 'member' || field.kind === 'multi_member') {
    const single = field.kind === 'member'
    return (
      <Members
        label={label}
        members={context.members}
        ids={typeof raw === 'string' ? [raw] : (list ?? [])}
        disabled={disabled}
        showErrors={showErrors}
        limit={single ? 1 : limit}
        onChange={(ids) => {
          onChange(single ? ids.at(0) : ids)
        }}
      />
    )
  }
  const error =
    list && list.length > limit
      ? t('compareMost', { count: limit })
      : typeof raw === 'string' && Array.from(raw).length > 1000
        ? t('textMost', { most: 1000 })
        : undefined
  return (
    <ValueInput
      field={{ ...field, name: label }}
      required={false}
      value={raw}
      showErrors={showErrors}
      disabled={disabled}
      error={error}
      onChange={(next) => {
        onChange(operand(next))
      }}
    />
  )
}

function Row({
  context,
  disabled,
  showErrors,
  focusRequest,
  value,
  choices,
  onChange,
}: Common & {
  readonly focusRequest: object | undefined
  readonly value: Condition
  readonly choices: ReturnType<typeof targets>
  readonly onChange: (next: Condition) => void
}) {
  const t = useMessages()
  const selectLabels = useSelectLabels()
  const target = targetOf(choices, value)
  const fields = choices.map(({ field, subject }) =>
    choiceOf(
      field.id,
      subject.property ? t(properties[subject.property]) : field.name,
      kindOf(field.kind).icon,
    ),
  )
  const stale = !target && value.fieldId !== undefined
  const operator = operatorOf(value)
  const options = target ? comparisonsOf(target.field) : []
  const supported = options.includes(operator)
  const input =
    target && supported ? operandField(target.field, operator) : undefined
  const raw = value.equals ?? value.value
  return (
    <>
      <SearchSelect
        label={t('compareField')}
        placeholder={t('compareChoose')}
        labels={selectLabels}
        items={fields}
        value={fields.find(({ id }) => id === target?.field.id) ?? null}
        focusRequest={focusRequest}
        disabled={disabled}
        error={
          stale
            ? t('valueStaleField')
            : showErrors && !target
              ? t('compareChoose')
              : undefined
        }
        onValueChange={(choice) => {
          const next = choices.find(({ field }) => field.id === choice?.id)
          if (!next || next === target) return
          const first = comparisonsOf(next.field).at(0)
          if (first) onChange({ ...next.subject, operator: first })
        }}
      />
      {target && (
        <Select
          key={target.field.id}
          label={t('compareOperator')}
          disabled={disabled}
          value={operator}
          error={supported ? undefined : t('compareChange')}
          options={(supported ? options : [operator, ...options]).map(
            (option) => ({
              value: option,
              label: t(labels[option]),
              disabled: !options.includes(option),
            }),
          )}
          onValueChange={(next) => {
            const op = options.find((option) => option === next)
            if (!op || op === operator) return
            const field = operandField(target.field, op)
            onChange({
              ...target.subject,
              operator: op,
              ...(field &&
                field.kind === input?.kind &&
                raw !== undefined &&
                comparisonValue(op, raw)),
            })
          }}
        />
      )}
      {target && input && (
        <Operand
          field={input}
          context={context}
          disabled={disabled}
          showErrors={showErrors}
          raw={raw}
          onChange={(next) => {
            onChange({
              ...target.subject,
              operator,
              ...(next !== undefined && comparisonValue(operator, next)),
            })
          }}
        />
      )}
    </>
  )
}

export function Conditions({
  context,
  conditions,
  disabled,
  showErrors = true,
  scalarOnly = false,
  limit = 20,
  onChange,
}: Omit<Common, 'showErrors'> & {
  readonly conditions: readonly Condition[]
  readonly showErrors?: boolean
  readonly scalarOnly?: boolean
  readonly limit?: number
  readonly onChange: (conditions: readonly Condition[]) => void
}) {
  const t = useMessages()
  const choices = targets(context)
  const [focus, setFocus] = useState<{ readonly row: number }>()
  function remove(index: number) {
    const rest = conditions.toSpliced(index, 1)
    onChange(rest)
    setFocus({ row: Math.min(index, rest.length - 1) })
  }
  return (
    <>
      {conditions.map((condition, index) => (
        <FormGroup
          key={index}
          label={t('compareRow', { position: index + 1 })}
          action={
            <IconButton
              icon="X"
              label={t('compareRemove', { position: index + 1 })}
              disabled={disabled}
              onClick={() => {
                remove(index)
              }}
            />
          }
        >
          <Row
            context={context}
            choices={scalarOnly ? stopTargets(choices, condition) : choices}
            value={condition}
            disabled={disabled}
            showErrors={showErrors}
            focusRequest={focus?.row === index ? focus : undefined}
            onChange={(next) => {
              onChange(conditions.with(index, next))
            }}
          />
        </FormGroup>
      ))}
      <div className="flex">
        <Button
          icon="Plus"
          size="sm"
          disabled={disabled || conditions.length >= limit}
          focusRequest={focus?.row === -1 ? focus : undefined}
          onClick={() => {
            onChange([...conditions, {}])
            setFocus({ row: conditions.length })
          }}
        >
          {t('compareAdd')}
        </Button>
      </div>
    </>
  )
}
