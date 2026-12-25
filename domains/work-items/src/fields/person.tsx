import type { GridPersonEdit } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { SearchSelect, useChoiceSearch, type Choice } from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useState } from 'react'
import { toPerson, usePersonOf } from '../people'
import { usePickerLabels } from '../picker-labels'
import type { WorkItem, WorkItemFieldType, WorkItemPeople } from '../types'
import { idsIn, idsValue } from '../values'
import { useDraft } from './choices'
import {
  common,
  everything,
  type FieldControlProps,
  type FieldEditorProps,
  type FieldKind,
} from './kind'

function matches(people: readonly PersonChoice[]): readonly Choice[] {
  return people
}

function usePeople(people: WorkItemPeople) {
  const [query, setQuery] = useState('')
  const { items, phase } = useChoiceSearch(query, people.search, matches)
  return { items, search: { query, onQueryChange: setQuery, phase } }
}

function PersonEditor({
  props: { field, value, people, onChange, onClose },
}: {
  props: FieldEditorProps
}) {
  const t = useMessages()
  const { directory } = usePickerLabels()
  const { items, search } = usePeople(people)
  const chosen = usePersonOf(people)(idsIn(value)[0])
  const allowClear = field.required !== true
  return (
    <SearchSelect
      defaultOpen
      restoreFocus={false}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      label={field.name}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={search}
      value={chosen ?? null}
      onValueChange={(choice) => {
        if ((choice || allowClear) && choice?.id !== chosen?.id)
          onChange(idsValue(choice ? [choice.id] : []))
      }}
      allowClear={allowClear}
    />
  )
}

function PeopleEditor({ props }: { props: FieldEditorProps }) {
  const { field, value, people } = props
  const t = useMessages()
  const { directory } = usePickerLabels()
  const { items, search } = usePeople(people)
  const personOf = usePersonOf(people)
  const draft = useDraft(
    idsIn(value).flatMap((id) => personOf(id) ?? []),
    props,
  )
  return (
    <SearchSelect
      defaultOpen
      restoreFocus={false}
      multiple
      label={field.name}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={search}
      error={draft.error}
      value={draft.value}
      onValueChange={draft.onValueChange}
      onOpenChange={draft.onOpenChange}
      allowClear={field.required !== true}
    />
  )
}

function PeopleControl({
  props: { field, label, error, focusRequest, value, people, onChange },
  multiple,
}: {
  props: FieldControlProps
  multiple: boolean
}) {
  const t = useMessages()
  const { directory } = usePickerLabels()
  const { items, search } = usePeople(people)
  const personOf = usePersonOf(people)
  const chosen = idsIn(value).flatMap((id) => personOf(id) ?? [])
  const shared = {
    label,
    placeholder: t('formEmpty'),
    error,
    focusRequest,
    allowClear: field.required !== true,
    items,
    search,
    labels: directory,
  }
  return multiple ? (
    <SearchSelect
      {...shared}
      multiple
      value={chosen}
      onValueChange={(next) => {
        onChange(idsValue(next.map(({ id }) => id)))
      }}
    />
  ) : (
    <SearchSelect
      {...shared}
      value={chosen[0] ?? null}
      onValueChange={(next) => {
        onChange(next ? idsValue([next.id]) : undefined)
      }}
    />
  )
}

export function personKind({
  multiple,
}: Extract<WorkItemFieldType, { kind: 'person' }>): FieldKind {
  return {
    ...common,
    icon: 'User',
    place: multiple ? 'row' : 'short',
    display: (value, { personOf }) => {
      const [first, ...others] = idsIn(value).flatMap(
        (id) => personOf(id) ?? [],
      )
      return first && { kind: 'people', people: [first, ...others], multiple }
    },
    queries: ({ id, name }, { people }) => [
      {
        ...everything,
        id,
        label: name,
        type: { kind: 'people', multiple, people },
      },
    ],
    column: {
      width: multiple ? 200 : 148,
      edit: ({ id, required }, { people, personOf }) => {
        const find = ({ values }: WorkItem) =>
          idsIn(values.get(id)).flatMap((one) => {
            const found = personOf(one)
            return found ? [toPerson(found)] : []
          })
        const shared: Pick<
          GridPersonEdit<WorkItem>,
          'kind' | 'allowClear' | 'search' | 'resolve'
        > = {
          kind: 'person',
          allowClear: required !== true,
          search: async (text, signal) =>
            (await people.search(text, signal)).map(toPerson),
          resolve: async (names, signal) => {
            const found = await people.resolve(names, signal)
            return new Map(
              Array.from(found, ([name, choice]) => [name, toPerson(choice)]),
            )
          },
        }
        return multiple
          ? { ...shared, multiple, value: find }
          : { ...shared, value: (row) => find(row)[0] ?? null }
      },
    },
    editor: (props) =>
      multiple ? (
        <PeopleEditor props={props} />
      ) : (
        <PersonEditor props={props} />
      ),
    control: (props) => <PeopleControl props={props} multiple={multiple} />,
  }
}
