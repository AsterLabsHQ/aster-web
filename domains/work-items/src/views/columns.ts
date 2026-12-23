import type { CellContent, GridColumn, GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { formatCalendarDate } from '@aster/ui'
import { useState } from 'react'
import { useDateTexts } from '../dates'
import { isEstimate } from '../estimate'
import { toPerson, usePersonOf } from '../people'
import type { WorkItem } from '../types'
import type { ViewContext } from '../view-props'

export function useColumns({
  schema,
  today,
  query,
  onQueryChange,
  onOpen,
}: Pick<
  ViewContext,
  'schema' | 'today' | 'query' | 'onQueryChange' | 'onOpen'
>) {
  const t = useMessages()
  const texts = useDateTexts(today)
  const { statuses, priorities, labels, people } = schema
  const personOf = usePersonOf(people)
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map())
  const [primary] = query.sort

  function options(
    choices: readonly GridOptionChoice[],
    ids: readonly string[],
  ): CellContent {
    const chosen = choices.filter((choice) => ids.includes(choice.id))
    if (chosen.length === 0) return { kind: 'empty' }
    return {
      kind: 'options',
      options: chosen,
      overflowText: (count) => t('gridMore', { count }),
      overflowLabel: (count) => t('gridMoreLabel', { count }),
    }
  }
  function owner({ owner: id }: WorkItem) {
    const person = personOf(id)
    return person ? toPerson(person) : null
  }
  function column(
    id: string,
    header: string,
    width: number,
    field: string,
    rest: Pick<GridColumn<WorkItem>, 'cell' | 'edit' | 'copyText'>,
  ): GridColumn<WorkItem> {
    const direction = primary?.fieldId === field ? primary.direction : undefined
    return {
      ...rest,
      id,
      header,
      width: widths.get(id) ?? width,
      minWidth: 96,
      maxWidth: 560,
      ...(direction && { sort: direction }),
      onSort: () => {
        onQueryChange({
          ...query,
          sort: [
            {
              fieldId: field,
              direction: direction === 'ascending' ? 'descending' : 'ascending',
            },
          ],
        })
      },
    }
  }
  const title: GridColumn<WorkItem> = {
    ...column('title', t('gridTitle'), 340, 'title', {
      cell: (row) => ({
        kind: 'link',
        text: row.title,
        onOpen: () => {
          onOpen(row.id)
        },
      }),
      edit: {
        kind: 'text',
        value: (row) => row.title,
        validate: (value) =>
          value.trim() === '' ? t('itemsTitleRequired') : undefined,
      },
    }),
    minWidth: 180,
    rowHeader: true,
    pinned: 'start',
  }
  const schedule = column('schedule', t('gridSchedule'), 240, 'start', {
    cell: ({ start, due }) =>
      start || due
        ? { kind: 'date', text: texts.range(start, due) }
        : { kind: 'empty' },
    copyText: ({ start, due }) =>
      start || due ? texts.range(start, due, formatCalendarDate) : '',
    edit: {
      kind: 'dateRange',
      value: ({ start, due }) => ({ start, end: due }),
    },
  })
  const person = column('owner', t('gridOwner'), 148, 'owner', {
    cell: (row) => {
      const value = owner(row)
      return value ? { kind: 'person', ...value } : { kind: 'empty' }
    },
    edit: {
      kind: 'person',
      allowClear: true,
      value: owner,
      search: async (text, signal) =>
        (await people.search(text, signal)).map(toPerson),
      resolve: async (names, signal) => {
        const found = await people.resolve(names, signal)
        return new Map(
          Array.from(found, ([name, choice]) => [name, toPerson(choice)]),
        )
      },
    },
  })
  const status = column('status', t('gridStatus'), 124, 'status', {
    cell: (row) => options(statuses, [row.status]),
    edit: { kind: 'options', choices: statuses, value: (row) => row.status },
  })
  const rest = [
    column('priority', t('gridPriority'), 108, 'priority', {
      cell: (row) =>
        options(priorities, row.priority === undefined ? [] : [row.priority]),
      edit: {
        kind: 'options',
        choices: priorities,
        allowClear: true,
        value: (row) => row.priority ?? null,
      },
    }),
    person,
    schedule,
    {
      ...column('estimate', t('gridEstimate'), 124, 'estimate', {
        cell: ({ estimate }) =>
          estimate === undefined
            ? { kind: 'empty' }
            : { kind: 'text', text: t('itemsHours', { hours: estimate }) },
        copyText: (row) => row.estimate ?? '',
        edit: {
          kind: 'text',
          value: (row) => row.estimate ?? '',
          validate: (value) =>
            isEstimate(value) ? undefined : t('itemsEstimateInvalid'),
        },
      }),
      align: 'end' as const,
    },
    column('labels', t('gridTags'), 220, 'labels', {
      cell: (row) => options(labels, row.labels),
      edit: {
        kind: 'options',
        choices: labels,
        multiple: true,
        allowClear: true,
        value: (row) => row.labels,
      },
    }),
    {
      ...column('key', t('gridId'), 112, 'key', {
        cell: (row) => ({ kind: 'text', text: row.key }),
      }),
    },
  ]
  return {
    table: [title, status, ...rest],
    plan: [
      { ...title, width: widths.get('title') ?? 248 },
      status,
      person,
      schedule,
    ],
    resize: (id: string, width: number) => {
      setWidths((current) => new Map(current).set(id, width))
    },
  }
}
