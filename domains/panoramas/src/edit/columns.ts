import type { Mapping, Source, SourceField, SourceType } from '../data/api'

export type ColumnDraft = {
  readonly key: string
  readonly id?: string
  readonly name: string
  readonly mappings?: readonly Mapping[]
  readonly unavailable?: boolean
}

export type Catalog = ReadonlyMap<string, SourceType>

export function sourceKey({ projectId, typeId }: Source) {
  return projectId + '/' + typeId
}

function kindOf(field: SourceField) {
  return field.formula ? 'formula:' + field.formula.resultKind : field.kind
}

function targetOf(catalog: Catalog, mapping: Mapping) {
  return catalog
    .get(sourceKey(mapping))
    ?.fields.find((field) => field.id === mapping.fieldId)
}

export function fieldsFor(
  catalog: Catalog,
  column: ColumnDraft,
  source: Source,
) {
  const key = sourceKey(source)
  const other = column.mappings?.find((one) => sourceKey(one) !== key)
  const fields = catalog.get(key)?.fields ?? []
  if (!other) return fields
  const target = targetOf(catalog, other)
  return fields.filter(
    (field) => target !== undefined && kindOf(field) === kindOf(target),
  )
}

export function remap(
  column: ColumnDraft,
  { projectId, typeId }: Source,
  fieldId: string | undefined,
): ColumnDraft {
  const source = sourceKey({ projectId, typeId })
  const mappings = (column.mappings ?? []).filter(
    (one) => sourceKey(one) !== source,
  )
  if (fieldId !== undefined) mappings.push({ projectId, typeId, fieldId })
  return { ...column, mappings }
}

export type Suggestion = {
  readonly name: string
  readonly mappings: readonly Mapping[]
}

const signature = (field: SourceField) => kindOf(field) + '/' + field.name

// Ambiguous names need a person to choose, even in the first project.
function uniqueFields(type: SourceType) {
  const byName = new Map<string, SourceField | undefined>()
  for (const field of type.fields) {
    const key = signature(field)
    byName.set(key, byName.has(key) ? undefined : field)
  }
  return byName
}

export function suggestions(
  catalog: Catalog,
  sources: readonly Source[],
  columns: readonly ColumnDraft[],
): Suggestion[] {
  const common = new Map<string, Mapping[]>()
  let first: SourceType | undefined
  for (const source of sources) {
    const type = catalog.get(sourceKey(source))
    if (!type) return []
    for (const [key, field] of uniqueFields(type)) {
      if (field && (!first || common.has(key))) {
        const mappings = common.get(key) ?? []
        const { projectId, typeId } = source
        mappings.push({ projectId, typeId, fieldId: field.id })
        common.set(key, mappings)
      }
    }
    first ??= type
  }
  const used = new Set(columns.map(({ name }) => name.trim()))
  return (first?.fields ?? []).flatMap((field) => {
    const mappings = common.get(signature(field))
    if (!mappings || mappings.length !== sources.length || used.has(field.name))
      return []
    return [{ name: field.name, mappings }]
  })
}
