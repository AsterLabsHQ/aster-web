import { useMessages } from '@aster/i18n/panoramas'
import {
  FilterLayout,
  FilterToolbar,
  IconButton,
  SearchList,
  SearchSelect,
  Select,
  type Choice,
  type FilterToolbarTarget,
} from '@aster/ui'
import type { ViewSort } from '@aster/view-query'
import { useState } from 'react'
import { useChoices } from '../texts'
import { directions, choice, controls } from './choices'
import { Filters } from './filters'
import { label } from '../comparisons'
import { predicate, type Available, type Query, type Rule } from './query'

type Controls = {
  readonly query: Query
  readonly onChange: (query: Query) => void
  readonly fields: readonly Available[]
}

function Order({
  query,
  fields,
  onChange,
  sorting,
}: Controls & { sorting: boolean }) {
  const picker = useChoices()
  const t = useMessages()
  const name = t('panoGridColumn')
  const items = fields.map(choice)
  const selected = sorting ? query.sort?.fieldId : query.group
  const [focus] = useState({})
  function choose(item: Choice | null) {
    const sort: ViewSort | undefined = item
      ? { fieldId: item.id, direction: query.sort?.direction ?? 'ascending' }
      : undefined
    onChange(sorting ? { ...query, sort } : { ...query, group: item?.id })
  }
  if (selected === undefined)
    return (
      <SearchList
        label={name}
        labels={picker}
        items={items}
        onValueChange={choose}
      />
    )
  const value = items.find((item) => item.id === selected) ?? null
  return (
    <FilterLayout>
      <div className="flex items-center gap-2">
        <div className="w-full min-w-0">
          <SearchSelect
            labelHidden
            label={name}
            labels={picker}
            items={items}
            placeholder={t('panoGridUnknown')}
            value={value}
            focusRequest={!sorting ? focus : undefined}
            onValueChange={choose}
          />
        </div>
        {sorting && query.sort && (
          <div className="w-full min-w-0">
            <Select
              labelHidden
              label={t('panoGridDirection')}
              focusRequest={focus}
              options={directions.map(([id, key]) => ({
                value: id,
                label: t(key),
              }))}
              value={query.sort.direction}
              onValueChange={(direction) => {
                if (direction === 'ascending' || direction === 'descending')
                  onChange({ ...query, sort: { fieldId: selected, direction } })
              }}
            />
          </div>
        )}
        <IconButton
          icon={controls.remove}
          label={t('panoGridRemove', {
            name: value?.label ?? t('panoGridUnknown'),
          })}
          onClick={() => {
            choose(null)
          }}
        />
      </div>
    </FilterLayout>
  )
}

// The standard toolbar shell keeps the search, chips, overflow and keyboard behavior.
// This endpoint has its own operands and accepts just one order in each direction.
export function Toolbar({ query, onChange, fields }: Controls) {
  const t = useMessages()
  const [session, setSession] = useState<{
    target: FilterToolbarTarget
    open: boolean
  } | null>(null)
  const active = session?.open === true ? session.target : null
  function change(target: FilterToolbarTarget | null) {
    setSession(
      target ? { target, open: true } : session && { ...session, open: false },
    )
  }
  function chip(row: Rule) {
    const column = fields.find(
      (field) => field.id === row.fieldId && field.operationsKind === row.kind,
    )
    const leaf = predicate(row)
    const value =
      typeof leaf?.value === 'boolean'
        ? t(leaf.value ? 'itemsYes' : 'itemsNo')
        : row.text
    const text = !leaf
      ? t('panoGridIncompleteChip')
      : leaf.value === undefined
        ? t(label(row.operator))
        : [t(label(row.operator)), value].join(' ')
    const name = column?.name ?? t('panoGridUnknown')
    return {
      id: row.id,
      field: name,
      text,
      invalid: !leaf || !column,
      removeLabel: t('panoGridRemove', { name }),
      onRemove: () => {
        change(null)
        onChange({
          ...query,
          rules: query.rules.filter((item) => item !== row),
        })
      },
    }
  }
  const selected =
    session?.target.kind === 'chip' ? session.target.id : undefined
  const kind = session?.target.kind
  const filter = t('panoGridFilter')
  const sort = t('panoGridSort')
  const group = t('panoGridGroup')
  const search = {
    label: t('panoGridSearch'),
    placeholder: t('panoGridSearch'),
    clearLabel: t('viewClearSearch'),
    value: query.text,
    onValueChange: (text: string) => {
      onChange({ ...query, text })
    },
  }
  const count = query.rules.length
  const one = t('badgeCount', { count: 1 })
  return (
    <FilterToolbar
      label={t('panoGridToolbar')}
      action={{
        label: filter,
        accessibleLabel: filter,
        count: count === 0 ? '' : t('badgeCount', { count }),
        icon: controls.filter,
      }}
      sort={{
        label: sort,
        accessibleLabel: sort,
        count: query.sort ? one : '',
        icon: controls.sort,
      }}
      group={{
        label: group,
        accessibleLabel: group,
        count: query.group === undefined ? '' : one,
        icon: controls.group,
      }}
      chips={query.rules.map(chip)}
      separator={query.match === 'any' ? t('panoGridOr') : undefined}
      overflowText={(hidden) => t('gridMore', { count: hidden })}
      overflowLabel={(hidden) => t('panoGridMore', { count: hidden })}
      search={search}
      active={active}
      onActiveChange={change}
    >
      {session &&
        (kind === 'sort' || kind === 'group' ? (
          <Order
            key={kind}
            fields={fields}
            query={query}
            onChange={onChange}
            sorting={kind === 'sort'}
          />
        ) : (
          <Filters
            key={selected}
            fields={fields}
            query={query}
            selected={selected}
            closed={!session.open}
            onChange={onChange}
          />
        ))}
    </FilterToolbar>
  )
}
