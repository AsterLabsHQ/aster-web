import type { Cell } from './navigation'
import type { CellRange, RangeSource } from './range'
import type {
  CellContent,
  GridCellCommit,
  GridColumn,
  GridPerson,
} from './types'

type ClipboardCell = {
  readonly text: string
  readonly value?: GridCellCommit['value']
}

type ClipboardDocument = {
  readonly version: 1
  readonly columns: readonly GridCellCommit['kind'][]
  readonly rows: readonly (readonly ClipboardCell[])[]
}

function visibleText(cell: CellContent) {
  switch (cell.kind) {
    case 'empty':
      return ''
    case 'options':
      return cell.options.map(({ label }) => label).join(', ')
    case 'people':
      return cell.people.map(({ name }) => name).join(', ')
    case 'person':
      return cell.name
    case 'node':
      return [cell.name, cell.state].join(' ')
    case 'link':
    case 'text':
    case 'date':
    case 'risk':
      return cell.text
  }
}

function columnKind<Row>({ edit }: GridColumn<Row>): GridCellCommit['kind'] {
  if (!edit) return 'text'
  switch (edit.kind) {
    case 'options':
      return edit.multiple === true ? 'options-multiple' : 'options-single'
    case 'person':
      return edit.multiple === true ? 'person-multiple' : 'person-single'
    case 'text':
    case 'dateRange':
      return edit.kind
  }
}

function personValue({ memberId, name, agent }: GridPerson) {
  return { memberId, name, agent }
}

function copyCell<Row>(column: GridColumn<Row>, row: Row): ClipboardCell {
  const text = column.copyText
    ? column.copyText(row)
    : visibleText(column.cell(row))
  const edit = column.edit
  if (!edit) return { text }
  if (edit.kind === 'person') {
    if (edit.multiple === true)
      return { text, value: edit.value(row).map(personValue) }
    const person = edit.value(row)
    return { text, value: person && personValue(person) }
  }
  return { text, value: edit.value(row) }
}

function quote({ text }: ClipboardCell) {
  return /[\t\r\n"]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

function tableCell({ text }: ClipboardCell) {
  const escaped = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
  return '<td>' + escaped + '</td>'
}

export function copyCells<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  range: CellRange | undefined,
) {
  const { top, bottom, left, right } = range ?? {
    top: anchor.row,
    bottom: anchor.row,
    left: anchor.column,
    right: anchor.column,
  }
  if (
    top < 0 ||
    bottom >= source.rowCount ||
    left < 1 ||
    right > source.columns.length
  )
    return
  const columns = source.columns.slice(left - 1, right)
  const rows: ClipboardCell[][] = []
  for (let index = top; index <= bottom; index++) {
    const display = source.getRow(index)
    if (!display) return
    if (display.kind === 'item')
      rows.push(columns.map((column) => copyCell(column, display.row)))
  }
  if (!rows.length) return
  const data: ClipboardDocument = {
    version: 1,
    columns: columns.map(columnKind),
    rows,
  }
  return {
    count: rows.length * columns.length,
    text: rows.map((row) => row.map(quote).join('\t')).join('\r\n'),
    html:
      '<table>' +
      rows
        .map((row) => '<tr>' + row.map(tableCell).join('') + '</tr>')
        .join('') +
      '</table>',
    json: JSON.stringify(data),
  }
}
