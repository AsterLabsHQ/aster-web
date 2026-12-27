import { useMessages } from '@aster/i18n/space-settings'
import {
  Checkbox,
  Description,
  FormGroup,
  SearchSelect,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import type { ItemType } from '../../data/places'
import { personChoice } from '../../places'
import type { Assignment } from './api'
import { fieldsError, kinds, type Draft, type Source } from './selection'
import { byKind } from './texts'

export function option({ id, name }: Source): Choice {
  return { kind: 'option', id, label: name }
}

export function labels(t: ReturnType<typeof useMessages>) {
  return {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('searchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
}

export function Fields({
  draft,
  people,
  types,
  onEdit,
}: {
  readonly draft: Draft
  readonly people: readonly Source[]
  readonly types: readonly ItemType[]
  readonly onEdit: (next: Draft) => void
}) {
  const t = useMessages()
  const [focus] = useState({})
  const issue = fieldsError(draft, people, types)
  const missing = draft.types.filter(
    (one) => !types.some((type) => type.id === one.id),
  )
  function toggle(kind: Assignment, checked: boolean) {
    onEdit({
      ...draft,
      kinds: checked
        ? [...draft.kinds, kind]
        : draft.kinds.filter((one) => one !== kind),
    })
  }
  return (
    <>
      <SearchSelect
        label={t('handoverSuccessor')}
        placeholder={t('handoverChoose')}
        focusRequest={focus}
        items={people.map(personChoice)}
        labels={{ ...labels(t), search: t('gridFilterPeople') }}
        value={draft.successor}
        error={
          issue === 'handoverMembers' || issue === 'handoverNobody'
            ? t(issue)
            : undefined
        }
        onValueChange={(successor) => {
          onEdit({ ...draft, successor })
        }}
      />
      <FormGroup
        label={t('handoverAssignments')}
        error={issue === 'handoverPickKind' ? t(issue) : undefined}
      >
        {kinds.map((kind) => (
          <Checkbox
            key={kind}
            label={t(byKind(kind))}
            checked={draft.kinds.includes(kind)}
            onCheckedChange={(checked) => {
              toggle(kind, checked)
            }}
          />
        ))}
      </FormGroup>
      <SearchSelect
        multiple
        allowClear
        label={t('handoverTypes')}
        placeholder={t('handoverAllTypes')}
        labels={labels(t)}
        items={[
          ...types.map(option),
          ...missing.map((one) => ({ ...one, disabled: true })),
        ]}
        value={draft.types}
        error={
          issue === 'handoverMissingType' || issue === 'handoverTypeLimit'
            ? t(issue)
            : undefined
        }
        onValueChange={(chosen) => {
          onEdit({ ...draft, types: chosen })
        }}
      />
      <Description>{t('handoverUnchanged')}</Description>
    </>
  )
}
