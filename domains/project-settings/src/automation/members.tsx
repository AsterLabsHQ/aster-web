import { useMessages } from '@aster/i18n/automation'
import { SearchSelect, type Choice } from '@aster/ui'
import { choiceOf, useSelectLabels } from '../choices'
import type { Member } from './port'

function memberChoices(
  members: readonly Member[],
  ids: readonly string[],
  unavailable: string,
) {
  const choices = members
    .filter((member) => !member.disabled)
    .map<Choice>(({ id, name, kind }) => ({
      kind: 'person',
      id,
      label: name,
      agent: kind === 'agent',
    }))
  const selected = ids.map<Choice>(
    (id) =>
      choices.find((choice) => choice.id === id) ?? {
        ...choiceOf(id, unavailable),
        disabled: true,
      },
  )
  const missing = selected.filter((choice) => choice.kind === 'option')
  return { items: [...choices, ...missing], selected, missing }
}

export function Members({
  members,
  ids,
  label,
  disabled,
  limit,
  onChange,
  showErrors = true,
}: {
  readonly members: readonly Member[]
  readonly ids: readonly string[]
  readonly label: string
  readonly disabled: boolean
  readonly limit: number
  readonly showErrors?: boolean
  readonly onChange: (ids: readonly string[]) => void
}) {
  const t = useMessages()
  const labels = { ...useSelectLabels(), search: t('gridFilterPeople') }
  const { items, selected, missing } = memberChoices(
    members,
    ids,
    t('valueMemberGone'),
  )
  const error =
    missing.length > 0
      ? t('valueMemberReplace')
      : showErrors && ids.length === 0
        ? t('valueMemberChoose')
        : ids.length > limit
          ? t('valueMemberLimit', { count: limit })
          : undefined
  if (limit === 1)
    return (
      <SearchSelect
        label={label}
        placeholder={t('valueMemberChoose')}
        items={items}
        labels={labels}
        value={selected.at(0) ?? null}
        disabled={disabled}
        error={error}
        onValueChange={(choice) => {
          onChange(choice ? [choice.id] : [])
        }}
      />
    )
  return (
    <SearchSelect
      multiple
      allowClear
      label={label}
      placeholder={t('valueMemberChoose')}
      items={items}
      labels={labels}
      value={selected}
      disabled={disabled}
      error={error}
      onValueChange={(people) => {
        onChange(people.map(({ id }) => id))
      }}
    />
  )
}
