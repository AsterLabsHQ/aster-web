import type { GridColumn } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useState } from 'react'
import { useViewFields } from '../fields/query'
import { kindOf, useFieldReading, type FieldKind } from '../fields'
import type { WorkItem, WorkItemField } from '../types'
import { currentStatus, type ViewContext } from '../view-props'
import { useFieldCell } from './cell-content'

type Column = GridColumn<WorkItem>
type Content = Pick<Column, 'cell' | 'edit' | 'copyText' | 'align'>

export function useColumns({
  schema,
  rules,
  today,
  query,
  onQueryChange,
  onOpen,
}: Pick<
  ViewContext,
  'schema' | 'rules' | 'today' | 'query' | 'onQueryChange' | 'onOpen'
>) {
  const t = useMessages()
  const { statuses, fields, roles, people } = schema
  const reading = useFieldReading(today, people)
  const cellOf = useFieldCell()
  const sortable = new Set(
    useViewFields(schema).flatMap(({ id, sortable }) => (sortable ? [id] : [])),
  )
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map())
  const [primary] = query.sort
  function column(
    id: string,
    header: string,
    width: number,
    // The field of a query that sorts by the column.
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
    if (sorted === undefined || !sortable.has(sorted)) return shape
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
  function content(
    { id }: WorkItemField,
    { display }: FieldKind,
    { copy, align }: NonNullable<FieldKind['column']>,
  ): Content {
    return {
      ...(align && { align }),
      ...(copy && {
        copyText: ({ values }) => copy(values.get(id), reading),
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
      const current = currentStatus(row, { schema, rules })
      const options = [
        ...(row.frozen === true
          ? [
              {
                id: 'state/frozen',
                label: t('itemFrozen'),
                hue: 'blue' as const,
              },
            ]
          : []),
        ...(row.terminated === true
          ? [
              {
                id: 'state/terminated',
                label: t('itemTerminated'),
                hue: 'gray' as const,
              },
            ]
          : []),
        ...(current ? [current] : []),
      ]
      return options.length > 0
        ? cellOf({ kind: 'options', options })
        : { kind: 'empty' }
    },
    // One status alone is no choice.
    ...(statuses.length > 1 && {
      edit: { kind: 'options', choices: statuses, value: (row) => row.status },
    }),
  })
  const rest = fields.flatMap((field) => {
    const { id, name, type, readOnly } = field
    const kind = kindOf(type)
    const { queries, column: shape } = kind
    if (!shape) return []
    const shown = content(field, kind, shape)
    return [
      column(
        id,
        name,
        shape.width,
        queries(field, reading).find(({ sortable }) => sortable)?.id,
        readOnly === true || !shape.edit
          ? shown
          : { ...shown, edit: shape.edit(field, reading) },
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
