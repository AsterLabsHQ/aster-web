import type {
  EditView,
  NewView,
  PanoramaView,
  Source,
  SourceType,
} from '../data/api'
import { sourceKey, type Catalog, type ColumnDraft } from './columns'
import { writeFilter, type Criteria } from './filters'

export type SourceDraft = Source & {
  readonly selected?: SourceType
  readonly criteria?: Criteria
}

export type Draft = {
  readonly name: string
  readonly visibility: PanoramaView['visibility']
  readonly scope: NonNullable<PanoramaView['scope']>
  readonly spaceId: string
  readonly sources: readonly SourceDraft[]
  readonly columns: readonly ColumnDraft[]
}

export function openDraft(
  view: PanoramaView | undefined,
  spaceId: string,
): Draft {
  return {
    name: view?.name ?? '',
    spaceId: view?.spaceId ?? spaceId,
    visibility: view?.visibility ?? 'private',
    scope: view?.scope ?? 'condition',
    sources: view?.sources ?? [],
    columns: (view?.columns ?? []).map((column) => ({
      ...column,
      key: column.id,
    })),
  }
}

// Only after the person confirmed dropping the mappings and any fixed items.
export function removeSource(draft: Draft, source: SourceDraft): Draft {
  const key = sourceKey(source)
  return {
    ...draft,
    sources: draft.sources.filter((one) => sourceKey(one) !== key),
    columns: draft.columns.flatMap((column) => {
      const old = column.mappings
      if (!old) return [column]
      const mappings = old.filter((one) => sourceKey(one) !== key)
      if (mappings.length === old.length) return [column]
      return mappings.length ? [{ ...column, mappings }] : []
    }),
  }
}

export function needsSources(draft: Draft, view: PanoramaView | undefined) {
  const original = view?.sources ?? []
  return (
    !view ||
    draft.sources.length !== original.length ||
    draft.sources.some((one, index) => one !== original.at(index))
  )
}

export function sourceProblem(
  source: SourceDraft,
  catalog: Catalog,
  replacing: boolean,
) {
  if (source.unavailable === true)
    return replacing ? 'panoRepairSource' : undefined
  const { criteria } = source
  if (
    criteria &&
    criteria.rows.length > 0 &&
    !writeFilter(catalog.get(sourceKey(source)), criteria)
  )
    return 'panoCheckConditions'
  return undefined
}

export function validName(value: string) {
  const trimmed = value.trim()
  return trimmed.length > 0 && Array.from(trimmed).length <= 120
}

export function columnProblem(column: ColumnDraft) {
  if (!validName(column.name)) return 'panoHeadingRequired'
  if (
    column.mappings?.length === 0 ||
    (column.id === undefined && !column.mappings)
  )
    return 'panoNeedMapping'
  return undefined
}

function editColumns(draft: Draft, view: PanoramaView) {
  const original = view.columns ?? []
  const columns = draft.columns.map((column) => {
    const { id, mappings } = column
    const name = column.name.trim()
    const prior = original.find((one) => one.id === id)
    return {
      ...(id !== undefined && { id }),
      ...(name !== prior?.name && { name }),
      ...(mappings && mappings !== prior?.mappings && { mappings }),
    }
  })
  if (
    original.length === columns.length &&
    columns.every((one) => one.name === undefined && !one.mappings)
  )
    return undefined
  return columns
}

function sourceInput(source: SourceDraft, catalog: Catalog) {
  const { projectId, typeId, criteria } = source
  const filter = criteria
    ? writeFilter(catalog.get(sourceKey(source)), criteria)
    : source.filter
  return { projectId, typeId, ...(filter && { filter }) }
}

// An omitted section retains its bindings on the server. In particular a rename
// must never replace a withheld source filter or resubmit the other defaults.
export function inputOf(
  view: PanoramaView | undefined,
  draft: Draft,
  catalog: Catalog,
): NewView | EditView | undefined {
  const { spaceId, visibility, scope } = draft
  const name = draft.name.trim()
  const replacing = needsSources(draft, view)
  if (
    !validName(name) ||
    spaceId === '' ||
    draft.sources.length > 200 ||
    draft.columns.length > 20 ||
    draft.columns.some(columnProblem) ||
    draft.sources.some((source) => sourceProblem(source, catalog, replacing))
  )
    return undefined
  const sources = draft.sources.map((source) => sourceInput(source, catalog))
  if (!view) {
    if (!sources.length) return undefined
    const columns = draft.columns.map(({ key, name, mappings }) => ({
      id: key,
      name: name.trim(),
      mappings: mappings ?? [],
    }))
    return {
      name,
      spaceId,
      visibility,
      scope,
      sources,
      ...(columns.length > 0 && { columns }),
    }
  }
  if (!view.canEdit) return undefined
  const columns = editColumns(draft, view)
  return {
    revision: view.revision,
    ...(view.name !== name && { name }),
    ...(replacing && { sources }),
    ...(columns && { columns }),
  }
}

export function conflicted(
  view: PanoramaView | undefined,
  current: PanoramaView | undefined,
) {
  return (
    view !== undefined &&
    (!current || current.revision !== view.revision || !current.canEdit)
  )
}
