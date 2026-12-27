import { useMessages } from '@aster/i18n/panoramas'
import {
  Button,
  Description,
  FormGroup,
  IconButton,
  Input,
  RadioGroup,
  SearchSelect,
  Select,
} from '@aster/ui'
import { useState } from 'react'
import type { SourceField, SourceType } from '../data/api'
import { ComparisonDate } from '../comparison-date'
import { booleans } from '../comparisons'
import { commands } from '../context'
import { useChoices } from '../texts'
import { choice, controls, matchChoices, optionChoices } from './choices'
import {
  comparisons,
  conditionOf,
  criteriaOf,
  filterFields,
  operators,
  takesValue,
  type Condition,
  type Criteria,
} from './filters'
import type { SourceDraft } from './model'

function Value({
  field,
  input,
  error,
  onChange,
}: {
  field: SourceField
  input: string
  error: string | undefined
  onChange: (value: string) => void
}) {
  const t = useMessages()
  const labels = useChoices()
  const label = t('panoCompareValue')
  if (field.kind === 'select' || field.kind === 'multi_select') {
    const items = optionChoices(field)
    return (
      <SearchSelect
        label={label}
        placeholder={t('panoChooseValue')}
        labels={labels}
        items={items}
        value={items.find(({ id }) => id === input) ?? null}
        onValueChange={(one) => {
          if (one) onChange(one.id)
        }}
        error={error}
      />
    )
  }
  if (field.kind === 'boolean')
    return (
      <Select
        label={label}
        placeholder={t('panoChooseValue')}
        options={booleans.map(([value, text]) => ({ value, label: t(text) }))}
        value={input}
        onValueChange={onChange}
        error={error}
      />
    )
  if (field.kind === 'date')
    return (
      <ComparisonDate
        label={t('panoCompareDate')}
        input={input}
        form={{ error }}
        onChange={onChange}
      />
    )
  return <Input label={label} value={input} onChange={onChange} error={error} />
}

function Predicate({
  fields,
  row,
  onChange,
  checked,
  focus,
}: {
  fields: readonly SourceField[]
  row: Condition
  onChange: (row: Condition) => void
  checked: boolean
  focus: object | undefined
}) {
  const t = useMessages()
  const labels = useChoices()
  const choices = fields.map(({ id, name }) => choice(id, name))
  const field = fields.find(({ id }) => id === row.fieldId)
  return (
    <>
      <SearchSelect
        label={t('panoCompareField')}
        labels={labels}
        items={choices}
        placeholder={t('panoChooseField')}
        value={choices.find(({ id }) => id === row.fieldId) ?? null}
        error={checked && !field ? t('panoChooseField') : undefined}
        focusRequest={focus}
        onValueChange={(one) => {
          const selected = fields.find(({ id }) => id === one?.id)
          if (selected && selected !== field) {
            const op = operators(selected).at(0)
            if (op) onChange({ fieldId: selected.id, op, input: '' })
          }
        }}
      />
      {field && (
        <Select
          label={t('panoCompare')}
          options={comparisons(field).map(({ text, value }) => ({
            value,
            label: t(text),
          }))}
          value={row.op}
          onValueChange={(value) => {
            const op = operators(field).find((one) => one === value)
            if (op) onChange({ ...row, op })
          }}
        />
      )}
      {field && takesValue(row.op) && (
        <Value
          field={field}
          input={row.input}
          error={
            checked && !conditionOf(fields, row)
              ? t('recordInvalid')
              : undefined
          }
          onChange={(input) => {
            onChange({ ...row, input })
          }}
        />
      )}
    </>
  )
}

export function Conditions({
  source,
  type,
  checked,
  onChange,
}: {
  source: SourceDraft
  type: SourceType
  checked: boolean
  onChange: (source: SourceDraft) => void
}) {
  const t = useMessages()
  const fields = filterFields(type)
  const [focus, setFocus] = useState<{ row: number }>()
  const current = source.criteria ?? criteriaOf(type, source.filter)
  const unavailable = source.unavailable === true
  if (!current || unavailable)
    return (
      <>
        <Description>
          {t(unavailable ? 'panoFilterWithheld' : 'panoFilterKept')}
        </Description>
        <div className="flex">
          <Button
            size={controls.size}
            onClick={() => {
              onChange({ projectId: source.projectId, typeId: source.typeId })
            }}
          >
            {t('panoClearFilter')}
          </Button>
        </div>
      </>
    )
  if (!fields.length)
    return <Description>{t('panoNoFilterFields')}</Description>
  const { rows, match } = current
  function change(criteria: Criteria) {
    onChange({ ...source, criteria })
  }
  return (
    <>
      {rows.length > 1 && (
        <RadioGroup<Criteria['match']>
          label={t('panoGridMatch')}
          options={matchChoices(t)}
          value={match}
          onValueChange={(next) => {
            change({ rows, match: next })
          }}
        />
      )}
      {rows.map((row, index) => (
        <FormGroup
          key={index}
          label={t('panoConditionAt', { position: index + 1 })}
          action={
            <IconButton
              icon={controls.clear}
              label={t('panoDropCondition', { position: index + 1 })}
              onClick={() => {
                change({ match, rows: rows.toSpliced(index, 1) })
                setFocus({ row: Math.min(index, rows.length - 2) })
              }}
            />
          }
        >
          <Predicate
            fields={fields}
            checked={checked}
            focus={focus?.row === index ? focus : undefined}
            row={row}
            onChange={(next) => {
              change({ match, rows: rows.with(index, next) })
            }}
          />
        </FormGroup>
      ))}
      {rows.length >= 63 && <Description>{t('panoGridLimit')}</Description>}
      <div className="flex">
        <Button
          size={controls.size}
          icon={commands.plus}
          focusRequest={focus?.row === -1 ? focus : undefined}
          disabled={rows.length >= 63}
          onClick={() => {
            change({
              match,
              rows: [...rows, { fieldId: '', op: 'eq', input: '' }],
            })
            setFocus({ row: rows.length })
          }}
        >
          {t('panoGridAdd')}
        </Button>
      </div>
    </>
  )
}
