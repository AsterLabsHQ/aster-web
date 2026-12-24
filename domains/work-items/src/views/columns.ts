import type {
  CellContent,
  GridColumn,
  GridColumnEdit,
  GridOptionChoice,
} from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { formatCalendarDate } from '@aster/ui'
import { useState } from 'react'
import { useDateTexts } from '../dates'
import { isFormatted, toTag, useFieldTexts } from '../field-kinds'
import { rangeFields, useViewFields } from '../fields'
import { toPerson, useNames, usePersonOf } from '../people'
import type { WorkItem, WorkItemField } from '../types'
import { datesOf, flagOf, idsOf, textOf } from '../values'
import type { ViewContext } from '../view-props'

type Column = GridColumn<WorkItem>
type Content = Pick<Column, 'cell' | 'edit' | 'copyText' | 'align'>

function widthOf({ type }: WorkItemField) {
  switch (type.kind) {
    case 'text':
      return 220
    case 'number':
      return 124
    case 'date':
      return 140
    case 'options':
      return type.multiple ? 220 : 108
    case 'tags':
      return 220
    case 'person':
      return type.multiple ? 200 : 148
    case 'dateRange':
      return 240
    case 'flag':
      return 96
  }
}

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
  const { flags, amount, validate } = useFieldTexts()
  const { statuses, fields, roles, people } = schema
  const personOf = usePersonOf(people)
  const sortable = new Set(
    useViewFields(schema).flatMap(({ id, sortable }) => (sortable ? [id] : [])),
  )
  const names = useNames()
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map())
  const [primary] = query.sort
  const more = {
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }

  function options(
    choices: readonly GridOptionChoice[],
    ids: readonly string[],
  ): CellContent {
    const chosen = choices.filter((choice) => ids.includes(choice.id))
    if (chosen.length === 0) return { kind: 'empty' }
    return { kind: 'options', options: chosen, ...more }
  }
  function column(
    id: string,
    header: string,
    width: number,
    // The field of a query that sorts by the column.
    sorted: string,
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
    if (!sortable.has(sorted)) return shape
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
  function choices(
    field: WorkItemField,
    choices: readonly GridOptionChoice[],
    multiple: boolean,
  ): GridColumnEdit<WorkItem> {
    const allowClear = field.required !== true
    return multiple
      ? {
          kind: 'options',
          choices,
          allowClear,
          multiple,
          value: (row) => idsOf(row, field.id),
        }
      : {
          kind: 'options',
          choices,
          allowClear,
          value: (row) => idsOf(row, field.id)[0] ?? null,
        }
  }
  function person(
    field: WorkItemField,
    multiple: boolean,
  ): GridColumnEdit<WorkItem> {
    const find = (row: WorkItem) =>
      idsOf(row, field.id).flatMap((id) => {
        const found = personOf(id)
        return found ? [toPerson(found)] : []
      })
    const shared = {
      kind: 'person' as const,
      allowClear: field.required !== true,
      search: async (
        text: string,
        signal: Parameters<typeof people.search>[1],
      ) => (await people.search(text, signal)).map(toPerson),
      resolve: async (
        names: readonly string[],
        signal: Parameters<typeof people.resolve>[1],
      ) => {
        const found = await people.resolve(names, signal)
        return new Map(
          Array.from(found, ([name, choice]) => [name, toPerson(choice)]),
        )
      },
    }
    return multiple
      ? { ...shared, multiple, value: find }
      : { ...shared, value: (row) => find(row)[0] ?? null }
  }
  function content(field: WorkItemField): Content {
    const { id, type } = field
    switch (type.kind) {
      case 'text':
      case 'number':
        return {
          ...(type.kind === 'number' && {
            align: 'end',
            copyText: (row: WorkItem) => textOf(row, id),
          }),
          cell: (row) => {
            const value = textOf(row, id)
            return value === ''
              ? { kind: 'empty' }
              : { kind: 'text', text: amount(field.type, value) }
          },
          edit: {
            kind: 'text',
            value: (row) => textOf(row, id),
            validate: validate(field),
          },
        }
      case 'options':
        return {
          cell: (row) => options(type.options, idsOf(row, id)),
          edit: choices(field, type.options, type.multiple),
        }
      case 'tags':
        return {
          cell: (row) => {
            const words = idsOf(row, id)
            return options(words.map(toTag), words)
          },
        }
      case 'person':
        return {
          cell: (row) => {
            const found = idsOf(row, id).flatMap((one) => {
              const known = personOf(one)
              return known ? [toPerson(known)] : []
            })
            const [first] = found
            if (!first) return { kind: 'empty' }
            return type.multiple
              ? { kind: 'people', people: found, label: names(found), ...more }
              : { kind: 'person', ...first }
          },
          edit: person(field, type.multiple),
        }
      case 'date':
        return {
          cell: (row) => {
            const { start } = datesOf(row, id)
            return start
              ? { kind: 'date', text: texts.date(start) }
              : { kind: 'empty' }
          },
          copyText: (row) => {
            const { start } = datesOf(row, id)
            return start ? formatCalendarDate(start) : ''
          },
          edit: {
            kind: 'dateRange',
            single: true,
            allowClear: field.required !== true,
            value: (row) => datesOf(row, id),
          },
        }
      case 'dateRange':
        return {
          cell: (row) => {
            const { start, end } = datesOf(row, id)
            return start || end
              ? { kind: 'date', text: texts.range(start, end) }
              : { kind: 'empty' }
          },
          copyText: (row) => {
            const { start, end } = datesOf(row, id)
            return start || end
              ? texts.range(start, end, formatCalendarDate)
              : ''
          },
          edit: {
            kind: 'dateRange',
            allowClear: field.required !== true,
            value: (row) => datesOf(row, id),
          },
        }
      case 'flag':
        return {
          cell: (row) => {
            const on = flagOf(row, id)
            return on === undefined
              ? { kind: 'empty' }
              : { kind: 'text', text: (on ? flags.on : flags.off).label }
          },
          edit: {
            kind: 'options',
            choices: [flags.on, flags.off],
            allowClear: field.required !== true,
            value: (row) => {
              const on = flagOf(row, id)
              return on === undefined ? null : (on ? flags.on : flags.off).id
            },
          },
        }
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
    cell: (row) => options(statuses, [row.status]),
    // One status alone is no choice.
    ...(statuses.length > 1 && {
      edit: { kind: 'options', choices: statuses, value: (row) => row.status },
    }),
  })
  const rest = fields.flatMap((field) => {
    const { id, name, type, readOnly } = field
    // A long text has its place in the drawer.
    if (type.kind === 'text' && type.format === 'paragraphs') return []
    if (isFormatted(type)) return []
    const { edit, ...shown } = content(field)
    const sorted = type.kind === 'dateRange' ? rangeFields(id).start : id
    return [
      column(
        id,
        name,
        widthOf(field),
        sorted,
        readOnly === true || !edit ? shown : { ...shown, edit },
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
