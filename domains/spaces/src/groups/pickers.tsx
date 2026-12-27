import { useMessages } from '@aster/i18n/space-settings'
import { SearchSelect, type Choice } from '@aster/ui'
import { useState } from 'react'
import type { Person } from '../data/members'
import { personChoice } from '../places'
import type { Department, SpaceGroupsApi } from './api'
import { useDepartments } from './data'

type Props = {
  readonly disabled: boolean
  readonly error?: string | undefined
  readonly focusRequest?: object | undefined
}

function pickerLabels(t: ReturnType<typeof useMessages>) {
  return {
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    clear: t('gridClearSelection'),
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
}

function peopleChoices(
  people: readonly Person[],
  ids: readonly string[],
  inactive: string,
) {
  const active = people.map(personChoice)
  const byId = new Map(active.map((entry) => [entry.id, entry]))
  // Keep an existing binding removable without offering an inactive person again.
  const selected = ids.map(
    (id) => byId.get(id) ?? personChoice({ id, name: inactive }),
  )
  return {
    items: [...active, ...selected.filter(({ id }) => !byId.has(id))],
    selected,
  }
}

export function People({
  people,
  ids,
  onChange,
  disabled,
  error,
  focusRequest,
}: Props & {
  readonly people: readonly Person[]
  readonly ids: readonly string[]
  readonly onChange: (ids: readonly string[]) => void
}) {
  const t = useMessages()
  const { items, selected } = peopleChoices(people, ids, t('policyInactive'))
  return (
    <SearchSelect
      multiple
      allowClear
      label={t('membersPeople')}
      placeholder={t('membersChoose')}
      items={items}
      value={selected}
      onValueChange={(next) => {
        onChange(next.map(({ id }) => id))
      }}
      disabled={disabled}
      error={error}
      focusRequest={focusRequest}
      labels={{
        ...pickerLabels(t),
        search: t('gridFilterPeople'),
        failed: t('gridSearchFailed'),
        overflowLabel: (count) => t('avatarOverflow', { count }),
      }}
    />
  )
}

function choice({ id, name }: Department): Choice {
  return { kind: 'option', id, label: name }
}

export function Departments({
  api,
  label,
  value,
  onChange,
  disabled,
  error,
  focusRequest,
}: Props & {
  readonly api: SpaceGroupsApi
  readonly label: string
  readonly value: readonly Department[]
  readonly onChange: (departments: readonly Department[]) => void
}) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const text = query.trim()
  const tooLong = Array.from(text).length > 120
  const { matches, phase } = useDepartments(api, tooLong ? '' : text)
  return (
    <SearchSelect
      multiple
      allowClear
      label={label}
      placeholder={t('groupChooseDepartments')}
      items={(text === '' ? value : matches).map(choice)}
      value={value.map(choice)}
      onValueChange={(next) => {
        onChange(next.map(({ id, label: name }) => ({ id, name })))
      }}
      disabled={disabled}
      error={error}
      focusRequest={focusRequest}
      search={{
        query,
        onQueryChange: setQuery,
        phase,
        note: tooLong
          ? t('textMost', { most: 120 })
          : text === ''
            ? t('groupStartSearch')
            : matches.length === 50
              ? t('groupNarrowSearch')
              : undefined,
      }}
      labels={{
        ...pickerLabels(t),
        search: t('groupDepartmentSearch'),
        failed: t('searchFailed'),
      }}
    />
  )
}
