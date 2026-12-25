import type { GridColumn } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { useState } from 'react'
import { kindOf, useFieldReading } from '../fields'
import type { WorkItem, WorkItemField } from '../types'
import type { ViewContext } from '../view-props'
import { useFieldCell } from './cell-content'

type Column = GridColumn<WorkItem>
type Content = Pick<Column, 'cell' | 'edit' | 'copyText' | 'align'>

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
  const { statuses, fields, roles, people } = schema
  const reading = useFieldReading(today, people)
  const cellOf = useFieldCell()
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map())
  const [primary] = query.sort
  function column(
    id: string,
    header: string,
    width: number,
    // Without it nobody can sort by the column.
    sorted: string | undefined,
    rest: Content,
  ): Column {
    const shape = {
      ...rest,
      id,
      header,
      width: widths.get(id) ?? width,
      minWidth: 96,
      maxWidth: 560,
    }
    if (sorted === undefined) return shape
    const direction =
      primary?.fieldId === sorted ? primary.direction : undefined
    return {
      ...shape,
      ...(direction && { sort: direction }),
      onSort: () => {
        onQueryChange({
          ...query,
          sort: [
            {
              fieldId: sorted,
              direction: direction === 'ascending' ? 'descending' : 'ascending',
            },
          ],
        })
      },
    }
  }
  function content({ id, type }: WorkItemField): Content {
    const { display, column } = kindOf(type)
    const { copy, align } = column
    return {
      ...(align && { align }),
      ...(copy && {
        copyText: ({ values }) => copy(values.get(id), reading.dates),
      }),
      cell: ({ values }) => {
        const shown = display(values.get(id), reading)
        return shown ? cellOf(shown) : { kind: 'empty' }
      },
    }
  }
  const title: Column = {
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
  const status = column('status', t('gridStatus'), 124, 'status', {
    cell: (row) => {
      const options = statuses.filter(({ id }) => id === row.status)
      return options.length === 0
        ? { kind: 'empty' }
        : cellOf({ kind: 'options', options })
    },
    edit: { kind: 'options', choices: statuses, value: (row) => row.status },
  })
  const rest = fields.flatMap((field) => {
    const { id, name, type, readOnly } = field
    const { place, queries, column: shape } = kindOf(type)
    // A long text has its place in the drawer.
    if (place === 'lines' || place === 'section') return []
    const shown = content(field)
    return [
      column(
        id,
        name,
        shape.width,
        queries(field, t, people).find(({ sortable }) => sortable)?.id,
        readOnly === true || !shape.edit
          ? shown
          : { ...shown, edit: shape.edit(field, t, people, reading.personOf) },
      ),
    ]
  })
  const key = column('key', t('gridId'), 112, 'key', {
    cell: (row) => ({ kind: 'text', text: row.key }),
  })
  return {
    table: [title, status, ...rest, key],
    plan: [
      { ...title, width: widths.get('title') ?? 248 },
      status,
      ...[roles.owner, roles.schedule].flatMap((id) =>
        rest.filter((one) => one.id === id),
      ),
    ],
    resize: (id: string, width: number) => {
      setWidths((current) => new Map(current).set(id, width))
    },
  }
}
