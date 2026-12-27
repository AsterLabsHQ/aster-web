import type { GridSelection } from '@aster/grid'
import { kindOf } from '../fields'
import type { RecordQuestion } from '../record/api'
import { fieldPrefix, task } from '../record/definition'
import { tableColumns } from '../table-columns'
import type { WorkItemField } from '../types'

// A window also contains grouping, layout and projection metadata.
export function exportQuery({
  typeId,
  viewId,
  quickFilterIds,
  search,
  filter,
  sorts,
  sort,
  formulaSort,
}: RecordQuestion) {
  return {
    typeId,
    search,
    filter,
    sorts,
    ...(viewId !== undefined && { viewId }),
    ...(quickFilterIds && { quickFilterIds }),
    ...(sort && { sort }),
    ...(formulaSort && { formulaSort }),
  }
}

export function exportSelection(selection: GridSelection) {
  if (selection.mode === 'some') return { recordIds: Array.from(selection.ids) }
  // The query cannot exclude individual items.
  return selection.except.size === 0 ? { recordIds: undefined } : undefined
}

function columnId(id: string) {
  if (id === task.owner) return '__assignees'
  if (id === task.schedule) return '__schedule'
  // A task estimate belongs to its schedule, without a separate export ID.
  return id.startsWith(fieldPrefix) ? id.slice(fieldPrefix.length) : undefined
}

export function exportColumns(
  fields: readonly WorkItemField[],
  names: {
    title: string
    status: string
    code: string
    id: string
    type: string
    parent: string
    owner: string
    schedule: string
  },
) {
  const rest = fields.flatMap(({ id, name, type }) => {
    const column = columnId(id)
    return column === undefined
      ? []
      : [{ id: column, name, shown: !!kindOf(type).column }]
  })
  const title = { id: '__title', name: names.title }
  const status = { id: '__status', name: names.status }
  const code = { id: '__code', name: names.code }
  const extras = [
    { id: '__id', name: names.id },
    { id: '__type', name: names.type },
    { id: '__parent', name: names.parent },
    { id: '__assignees', name: names.owner },
    { id: '__schedule', name: names.schedule },
  ]
  return {
    visible: tableColumns(
      title.id,
      status.id,
      rest.filter((field) => field.shown).map((field) => field.id),
      code.id,
    ),
    columns: [
      ...tableColumns(title, status, rest, code),
      ...extras.filter((extra) => !rest.some((field) => field.id === extra.id)),
    ],
  }
}
