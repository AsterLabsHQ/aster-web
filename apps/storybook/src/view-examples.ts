import { useMessages } from '@aster/i18n/stories'
import type { PeopleSource, ViewField } from '@aster/view-query'
import { useState } from 'react'
import { useFormChoices } from './form-examples'
import { requestPeople } from './view-query-server'

export function useFields(longName = false) {
  const t = useMessages()
  const { people, statuses } = useFormChoices(longName)
  const [search] = useState(
    (): PeopleSource['search'] => (query, signal) =>
      requestPeople(people, query, signal),
  )
  const labels = [
    { kind: 'option', id: 'web', hue: 'blue', label: t('gridWeb') },
    { kind: 'option', id: 'mobile', hue: 'orange', label: t('gridMobile') },
    { kind: 'option', id: 'ux', hue: 'purple', label: t('gridUX') },
    { kind: 'option', id: 'platform', hue: 'teal', label: t('gridPlatform') },
  ] as const
  const common = { filterable: true, sortable: true, groupable: true }
  const fields: ViewField[] = [
    {
      ...common,
      id: 'status',
      label: t('gridStatus'),
      icon: 'CircleCheck',
      type: { kind: 'options', multiple: false, options: statuses },
    },
    {
      ...common,
      id: 'title',
      label: t('gridTitle'),
      icon: 'FileText',
      type: { kind: 'text' },
    },
    {
      ...common,
      id: 'owner',
      label: t('gridOwner'),
      icon: 'User',
      type: {
        kind: 'people',
        multiple: false,
        people: {
          search,
          find: (id) => people.find((person) => person.id === id),
        },
      },
    },
    {
      ...common,
      id: 'due',
      label: t('gridEnd'),
      icon: 'Calendar',
      type: { kind: 'date' },
    },
    {
      ...common,
      id: 'estimate',
      label: t('gridEstimate'),
      icon: 'Hash',
      type: { kind: 'number' },
    },
    {
      ...common,
      id: 'labels',
      label: t('gridTags'),
      icon: 'Bookmark',
      type: { kind: 'options', multiple: true, options: labels },
    },
  ]
  return { fields, statuses, people, labels }
}
