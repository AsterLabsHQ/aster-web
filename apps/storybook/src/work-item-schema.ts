import { useMessages } from '@aster/i18n/stories'
import { addDays, type CalendarDate } from '@aster/ui'
import type {
  WorkItem,
  WorkItemField,
  WorkItemSchema,
  WorkItemType,
  WorkItemValue,
} from '@aster/work-items'
import { useState } from 'react'
import { people as team } from './people'
import { requestPeople } from './view-query-server'

// Bugs have other fields than the rest, and no schedule.
function fieldsOf(
  type: WorkItemType,
  t: ReturnType<typeof useMessages>,
): Pick<WorkItemSchema, 'fields' | 'roles' | 'card' | 'kind'> {
  const owner: WorkItemField = {
    id: 'owner',
    name: t('gridOwner'),
    type: { kind: 'person', multiple: false },
  }
  const labels: WorkItemField = {
    id: 'labels',
    name: t('gridTags'),
    type: {
      kind: 'options',
      multiple: true,
      options: [
        { id: 'web', label: t('gridWeb'), hue: 'blue' },
        { id: 'mobile', label: t('gridMobile'), hue: 'orange' },
        { id: 'ux', label: t('gridUX'), hue: 'purple' },
        { id: 'platform', label: t('gridPlatform'), hue: 'teal' },
      ],
    },
  }
  const description: WorkItemField = {
    id: 'description',
    name: t('formDescription'),
    type: { kind: 'text', format: 'paragraphs' },
  }
  function levels(name: string, required: boolean): WorkItemField {
    return {
      id: 'priority',
      name,
      required,
      type: {
        kind: 'options',
        multiple: false,
        options: [
          { id: 'high', label: t('gridHigh'), hue: 'red' },
          { id: 'medium', label: t('gridMedium'), hue: 'orange' },
          { id: 'low', label: t('gridLow'), hue: 'gray' },
        ],
      },
    }
  }
  if (type === 'defect')
    return {
      fields: [
        levels(t('itemsSeverity'), true),
        owner,
        {
          id: 'reviewers',
          name: t('gridReviewers'),
          required: true,
          type: { kind: 'person', multiple: true },
        },
        { id: 'found', name: t('itemsFound'), type: { kind: 'date' } },
        {
          id: 'regression',
          name: t('itemsRegression'),
          type: { kind: 'flag' },
        },
        {
          id: 'confidence',
          name: t('itemsConfidence'),
          readOnly: true,
          type: { kind: 'number', unit: 'percent' },
        },
        {
          id: 'report',
          name: t('itemsReport'),
          type: { kind: 'text', format: 'link' },
        },
        labels,
        description,
      ],
      roles: { owner: 'owner', priority: 'priority' },
      card: ['labels', 'regression', 'confidence'],
      kind: t(type),
    }
  return {
    fields: [
      levels(t('gridPriority'), false),
      owner,
      { id: 'schedule', name: t('gridSchedule'), type: { kind: 'dateRange' } },
      {
        id: 'estimate',
        name: t('gridEstimate'),
        type: { kind: 'number', unit: 'hours' },
      },
      labels,
      description,
    ],
    roles: {
      owner: 'owner',
      schedule: 'schedule',
      estimate: 'estimate',
      priority: 'priority',
    },
    card: ['labels', 'estimate'],
    kind: t(type),
  }
}

export function useSchema(type: WorkItemType) {
  const t = useMessages()
  const [schema] = useState(() => {
    const people = team.map(({ id, name, kind }) => ({
      kind: 'person' as const,
      id,
      label: t(name),
      agent: kind === 'agent',
    }))
    return {
      people,
      schema: {
        ...fieldsOf(type, t),
        statuses: [
          { id: 'planned', label: t('gridPlanned'), hue: 'gray', done: false },
          {
            id: 'active',
            label: t('gridInProgress'),
            hue: 'blue',
            done: false,
          },
          { id: 'review', label: t('gridReview'), hue: 'purple', done: false },
          {
            id: 'blocked',
            label: t('gridBlocked'),
            hue: 'orange',
            done: false,
          },
          {
            id: 'done',
            label: t('gridDone'),
            hue: 'green',
            variant: 'solid',
            done: true,
          },
        ],
        people: {
          me: people[0]?.id ?? '',
          find: (id) => people.find((person) => person.id === id),
          search: (query, signal) => requestPeople(people, query, signal),
          resolve: (names) =>
            Promise.resolve(
              new Map(
                names.flatMap((name) =>
                  people
                    .filter(({ label }) => label === name)
                    .map((person) => [name, person] as const),
                ),
              ),
            ),
        },
      } satisfies WorkItemSchema,
    }
  })
  return schema
}

type Example = {
  readonly index: number
  readonly today: CalendarDate
  readonly people: readonly { readonly id: string }[]
  readonly description: string
}

function exampleValue(
  { type }: WorkItemField,
  { index: i, today, people, description }: Example,
): WorkItemValue | undefined {
  const start = addDays(today, ((i * 11) % 29) - 20)
  const text = (text: string): WorkItemValue => ({ kind: 'text', text })
  const ids = (...found: readonly (string | undefined)[]) => {
    const known = found.filter((one) => one !== undefined)
    return known.length === 0 ? undefined : { kind: 'ids' as const, ids: known }
  }
  switch (type.kind) {
    case 'text':
      if (type.format === 'paragraphs')
        return i % 5 === 4 ? undefined : text(description)
      return i % 3 === 2
        ? undefined
        : text('https://aster.example/reports/' + String(4000 + i * 7))
    case 'number':
      if (type.unit === 'percent') return text(String((i * 15) % 101))
      return i % 7 === 6 ? undefined : text(String(((i * 5) % 32) + 4))
    case 'options':
      if (type.multiple)
        return ids(
          ...type.options
            .filter((_, bit) => ((i * 3) & (1 << bit)) !== 0)
            .slice(0, 2)
            .map((option) => option.id),
        )
      return ids(type.options.at((i * 5) % 4)?.id)
    case 'person':
      if (type.multiple)
        return ids(
          ...people.filter((_, at) => (i + at) % 3 === 0).map(({ id }) => id),
        )
      return ids(i % 6 === 5 ? undefined : people.at((i * 3) % 5)?.id)
    case 'tags':
      return ids(...['Launch', 'Mobile', 'Q1'].slice(i % 4))
    case 'date':
      return i % 9 === 8 ? undefined : { kind: 'dates', start }
    case 'dateRange':
      return i % 9 === 8
        ? undefined
        : { kind: 'dates', start, end: addDays(start, 2 + ((i * 5) % 11)) }
    case 'flag':
      return i % 4 === 3 ? undefined : { kind: 'flag', on: i % 4 === 0 }
    // The stories have no storage.
    case 'files':
      return undefined
  }
}

export function useItems(
  type: WorkItemType,
  { statuses, fields }: WorkItemSchema,
  people: readonly { readonly id: string }[],
  today: CalendarDate,
) {
  const t = useMessages()
  return useState(() => {
    const titles = [
      t('gridReports'),
      t('gridDashboard'),
      t('gridExport'),
      t('boardSync'),
      t('gridSearch'),
      t('gridFilters'),
      t('gridAccess'),
      t('gridShortcuts'),
      t('gridPlan'),
      t('gridDigest'),
      t('gridLocales'),
      t('gridInvite'),
      t('boardTitle'),
      t('gridCharts'),
      t('gridRoles'),
      t('gridDefaults'),
      t('boardLongTitle'),
    ]
    return Array.from({ length: 68 }, (_, index): WorkItem => {
      const id = String(1001 + index)
      const description = t('drawerDescription')
      const example = { index, today, people, description }
      return {
        id,
        key: t('gridRecord', { id }),
        type,
        title: titles.at(index % titles.length) ?? t('gridPlan'),
        status: statuses.at((index * 7) % 5)?.id ?? 'planned',
        values: new Map(
          fields.flatMap((field) => {
            const value = exampleValue(field, example)
            // A required field is never empty.
            if (value) return [[field.id, value]]
            return field.required === true && field.type.kind === 'options'
              ? [[field.id, { kind: 'ids', ids: ['low'] }]]
              : []
          }),
        ),
      }
    })
  })
}
