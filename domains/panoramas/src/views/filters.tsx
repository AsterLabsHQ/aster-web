import { useMessages } from '@aster/i18n/panoramas'
import {
  Button,
  FilterLayout,
  FilterRow,
  IconButton,
  Input,
  SearchList,
  SearchSelect,
  Select,
  type Choice,
} from '@aster/ui'
import { useId, useState } from 'react'
import { ComparisonDate } from '../comparison-date'
import { useChoices } from '../texts'
import { choice, controls } from './choices'
import { booleans, matches, label, operators } from '../comparisons'
import {
  predicate,
  ruleFor,
  type Available,
  type Query,
  type Rule,
} from './query'

type Focus = { readonly id: string; readonly target: 'column' | 'value' }

function Operand({
  row,
  name,
  focus,
  closed,
  onChange,
}: {
  row: Rule
  name: string
  focus: object | undefined
  closed: boolean
  onChange: (text: string) => void
}) {
  const t = useMessages()
  const value = t('panoGridValue', { name })
  if (row.operator === 'is_empty' || row.operator === 'is_set') return null
  if (row.kind === 'boolean')
    return (
      <Select
        labelHidden
        label={value}
        focusRequest={focus}
        options={booleans.map(([id, key]) => ({ value: id, label: t(key) }))}
        value={row.text}
        onValueChange={onChange}
      />
    )
  if (row.kind === 'date')
    return (
      <ComparisonDate
        label={value}
        focus={focus}
        input={row.text}
        onChange={onChange}
      />
    )
  return (
    <Input
      labelHidden
      label={row.kind === 'select' ? t('panoGridChoice', { name }) : value}
      size={controls.size}
      focusRequest={focus}
      value={row.text}
      onChange={onChange}
      delay={{
        closed,
        validate: (text) =>
          text !== '' && !predicate({ ...row, text })
            ? t('panoGridDecimal')
            : undefined,
      }}
    />
  )
}

export function Filters({
  query,
  fields,
  selected,
  closed,
  onChange,
}: {
  query: Query
  fields: readonly Available[]
  selected: string | undefined
  closed: boolean
  onChange: (query: Query) => void
}) {
  const t = useMessages()
  const picker = useChoices()
  const prefix = useId()
  const [serial, setSerial] = useState(0)
  const { rules } = query
  const [choosing, setChoosing] = useState(false)
  const [focus, setFocus] = useState<Focus>({
    id: selected ?? rules.at(0)?.id ?? '',
    target: 'column',
  })
  function add({ id }: Choice) {
    const column = fields.find((field) => field.id === id)
    if (!column) return
    const row = ruleFor(prefix + String(serial), column)
    setSerial(serial + 1)
    setChoosing(false)
    setFocus({ id: row.id, target: 'value' })
    onChange({ ...query, rules: [...rules, row] })
  }
  if (choosing || rules.length === 0)
    return (
      <SearchList
        label={t('panoGridColumn')}
        labels={picker}
        items={fields.map(choice)}
        onValueChange={add}
      />
    )
  function render(row: Rule, index: number) {
    const field = fields.find(
      (item) => item.id === row.fieldId && item.operationsKind === row.kind,
    )
    const name = field?.name ?? t('panoGridUnknown')
    const request = row.id === focus.id ? focus : undefined
    function update(changed: Rule) {
      onChange({
        ...query,
        rules: rules.map((item) => (item === row ? changed : item)),
      })
    }
    function choose(next: Choice | null) {
      const column = fields.find((item) => item.id === next?.id)
      if (!column || column.id === row.fieldId) return
      setFocus({ id: row.id, target: 'value' })
      update(ruleFor(row.id, column))
    }
    function remove() {
      const rest = rules.filter((item) => item !== row)
      const next = rest.at(index) ?? rest.at(index - 1)
      if (next) setFocus({ id: next.id, target: 'column' })
      onChange({ ...query, rules: rest })
    }
    const ops = operators(row.kind)
    const drop = (
      <IconButton
        icon={controls.remove}
        label={t('panoGridRemove', { name })}
        onClick={remove}
        focusRequest={!field ? request : undefined}
      />
    )
    if (!field)
      return (
        <FilterRow
          key={row.id}
          field={name}
          grouped={false}
          enter={false}
          invalid
          remove={drop}
        />
      )
    return (
      <FilterRow
        key={row.id}
        grouped={false}
        enter={false}
        field={
          <SearchSelect
            labelHidden
            label={t('panoGridColumn')}
            labels={picker}
            items={fields.map(choice)}
            value={choice(field)}
            placeholder={t('panoGridColumn')}
            focusRequest={request?.target === 'column' ? request : undefined}
            onValueChange={choose}
          />
        }
        operator={
          <Select
            labelHidden
            label={t('panoGridOperator', { name })}
            options={ops.map((op) => ({ value: op, label: t(label(op)) }))}
            value={row.operator}
            onValueChange={(value) => {
              const operator = ops.find((op) => op === value)
              if (operator) update({ ...row, operator })
            }}
          />
        }
        value={
          <Operand
            key={field.id}
            row={row}
            closed={closed}
            name={name}
            focus={request?.target === 'value' ? request : undefined}
            onChange={(text) => {
              update({ ...row, text })
            }}
          />
        }
        remove={drop}
      />
    )
  }
  // The outer connector also takes one of the 64 nodes allowed by the query.
  const full = rules.length >= 63
  return (
    <FilterLayout
      head={
        rules.length > 1 && (
          <Select
            labelHidden
            label={t('panoGridMatch')}
            value={query.match}
            options={matches.map(([value, key]) => ({ value, label: t(key) }))}
            onValueChange={(match) => {
              if (match === 'all' || match === 'any')
                onChange({ ...query, match })
            }}
          />
        )
      }
      foot={
        <Button
          variant={controls.quiet}
          size={controls.compact}
          icon={controls.add}
          disabled={full}
          onClick={() => {
            setChoosing(true)
          }}
        >
          {t('panoGridAdd')}
        </Button>
      }
      hint={full ? t('panoGridLimit') : undefined}
    >
      {rules.map(render)}
    </FilterLayout>
  )
}
