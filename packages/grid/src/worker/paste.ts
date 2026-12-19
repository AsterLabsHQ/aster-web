import { rowLimit, maxLength, maxCells, maxColumns } from './limits'

export type ClipboardInput = {
  readonly text?: string | undefined
  readonly json?: string | undefined
  readonly html?: string | undefined
}

const kinds = [
  'text',
  'options-single',
  'options-multiple',
  'person-single',
  'person-multiple',
  'dateRange',
] as const
type Kind = (typeof kinds)[number]
type Person = {
  readonly memberId: string
  readonly name: string
  readonly agent?: boolean | undefined
}
type Day = {
  readonly year: number
  readonly month: number
  readonly day: number
}
type Dates = {
  readonly start?: Day | undefined
  readonly end?: Day | undefined
}
export type ClipboardCell = {
  readonly text: string
  readonly value?:
    string | null | readonly string[] | Person | readonly Person[] | Dates
}
export type ClipboardDocument = {
  readonly version: 1
  readonly columns: readonly Kind[]
  readonly rows: readonly (readonly ClipboardCell[])[]
}

function fields(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => keys.includes(key))
  )
}

function person(value: unknown) {
  return (
    fields(value, ['memberId', 'name', 'agent']) &&
    typeof value.memberId === 'string' &&
    !!value.memberId &&
    typeof value.name === 'string' &&
    (value.agent === undefined || typeof value.agent === 'boolean')
  )
}

function day(value: unknown) {
  return (
    value === undefined ||
    (fields(value, ['year', 'month', 'day']) &&
      Number.isSafeInteger(value.year) &&
      Number.isSafeInteger(value.month) &&
      Number.isSafeInteger(value.day))
  )
}

function valid(kind: Kind, value: unknown) {
  switch (kind) {
    case 'text':
      return value === undefined || typeof value === 'string'
    case 'options-single':
      return value === null || typeof value === 'string'
    case 'options-multiple':
      return Array.isArray(value) && value.every((id) => typeof id === 'string')
    case 'person-single':
      return value === null || person(value)
    case 'person-multiple':
      return Array.isArray(value) && value.every(person)
    case 'dateRange':
      return (
        fields(value, ['start', 'end']) && day(value.start) && day(value.end)
      )
  }
}

function isKind(value: unknown): value is Kind {
  return kinds.some((kind) => kind === value)
}

function documentShape(value: unknown): value is ClipboardDocument {
  if (!fields(value, ['version', 'columns', 'rows']) || value.version !== 1)
    return false
  const { rows, columns } = value
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > rowLimit ||
    !Array.isArray(columns) ||
    !columns.length ||
    columns.length > maxColumns ||
    rows.length * columns.length > maxCells ||
    !columns.every(isKind)
  )
    return false
  return rows.every(
    (row) =>
      Array.isArray(row) &&
      row.length === columns.length &&
      row.every((cell: unknown, index) => {
        const kind = columns.at(index)
        if (kind === undefined) return false
        return (
          fields(cell, ['text', 'value']) &&
          typeof cell.text === 'string' &&
          valid(kind, cell.value)
        )
      }),
  )
}

function textDocument(rows: ClipboardCell[][]): ClipboardDocument | undefined {
  let width = 0
  for (const row of rows) width = Math.max(width, row.length)
  if (!width || width > maxColumns || width * rows.length > maxCells) return
  return {
    version: 1,
    columns: Array.from({ length: width }, () => 'text' as const),
    rows,
  }
}

function quotedEnd(text: string, start: number) {
  if (text.at(start) !== '"') return
  let next = start + 1
  for (;;) {
    const quote = text.indexOf('"', next)
    if (quote < 0) return
    const end = quote + 1
    if (end === text.length || /[\r\n\t]/.test(text.charAt(end))) return end
    if (text.at(end) !== '"') return
    next = end + 1
  }
}

function plain(text: string) {
  const rows: ClipboardCell[][] = []
  let row: ClipboardCell[] = []
  let start = 0,
    count = 0
  // Tabs and line breaks are separators only outside a quoted field.
  do {
    if (++count > maxCells || row.length >= maxColumns) return
    let end = quotedEnd(text, start)
    let content: string
    if (end !== undefined) {
      content = text.slice(start + 1, end - 1).replaceAll('""', '"')
    } else {
      end = start
      while (end < text.length && !/[\t\r\n]/.test(text.charAt(end))) end++
      content = text.slice(start, end)
    }
    row.push({ text: content })
    if (text.at(end) !== '\t') {
      rows.push(row)
      row = []
      if (text.at(end) === '\r' && text.at(end + 1) === '\n') end++
      if (end + 1 >= text.length) break
    }
    start = end + 1
  } while (start <= text.length)
  return textDocument(rows)
}

const entities = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', '\u00a0'],
])
function decode(text: string) {
  return text.replace(
    /&(#[xX][\da-fA-F]+|#\d+|[A-Za-z]+);/g,
    (match: string, key: string) => {
      if (!key.startsWith('#')) return entities.get(key) ?? match
      const code = Number(key.slice(1).replace(/^x/i, '0x'))
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    },
  )
}

function table(html: string) {
  const rows: ClipboardCell[][] = []
  let row: ClipboardCell[] | undefined
  let content: string | undefined
  let count = 0,
    inside = false
  let ignored: string | undefined
  if (html.lastIndexOf('<!--') > html.lastIndexOf('-->')) return
  // Read text tokens only. No document or resource loader exists in this worker.
  for (const [token, slash, tag] of html.matchAll(
    /<!--[\s\S]*?-->|<(\/?)([\w:-]+)(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+|</g,
  )) {
    if (token.startsWith('<!--')) continue
    const closing = slash === '/'
    if (ignored !== undefined) {
      if (closing && tag?.toLowerCase() === ignored) ignored = undefined
      continue
    }
    if (tag === undefined) {
      if (content !== undefined) content += decode(token)
      continue
    }
    switch (tag.toLowerCase()) {
      case 'table':
        if (closing) return inside && !row ? textDocument(rows) : undefined
        if (inside) return
        inside = true
        break
      case 'tr':
        if (!inside) break
        if (closing) {
          if (!row || row.length === 0 || content !== undefined) return
          rows.push(row)
          row = undefined
        } else {
          if (row) return
          row = []
        }
        break
      case 'th':
      case 'td':
        if (!row) break
        if (closing) {
          if (content === undefined) return
          row.push({ text: content })
          content = undefined
        } else {
          if (
            content !== undefined ||
            ++count > maxCells ||
            row.length >= maxColumns ||
            /\b(?:col|row)span\s*=(?!\s*(?:"1"|'1'|1)(?=[\s/>]))/i.test(token)
          )
            return
          content = ''
        }
        break
      case 'br':
        if (content !== undefined) content += '\n'
        break
      case 'style':
      case 'script':
        if (!closing) ignored = tag.toLowerCase()
        break
    }
  }
  return
}

export function parseClipboard({
  json,
  text,
  html,
}: ClipboardInput): ClipboardDocument | undefined {
  if ((json ?? text ?? html ?? '').length > maxLength) return
  if (json !== undefined) {
    try {
      const value: unknown = JSON.parse(json)
      if (documentShape(value)) return value
    } catch {
      return
    }
    return
  }
  if (text !== undefined) return plain(text)
  if (html !== undefined) return table(html)
  return
}
