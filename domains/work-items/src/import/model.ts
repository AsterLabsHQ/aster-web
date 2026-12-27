import type { LocalFile } from '@aster/platform'
import type {
  ImportColumn,
  ImportFormat,
  ImportMapping,
  ImportMode,
  ImportPreview,
  ImportSession,
} from './api'

export function fileKind(
  file: LocalFile,
): ImportFormat | 'too_large' | 'wrong_kind' | 'unreadable' {
  if (file.size > 10 * 1024 * 1024) return 'too_large'
  if (!file.size) return 'unreadable'
  const name = file.name.toLowerCase()
  if (name.endsWith('.xlsx')) return 'xlsx'
  if (name.endsWith('.csv')) return 'csv'
  return 'wrong_kind'
}

export function targetOf(column: ImportColumn) {
  return column.ignored === true || column.status === 'ignored'
    ? ''
    : column.target
}

type Field = { id: string; name: string }
export function option({ id, name }: Field) {
  return { id, label: name, kind: 'option' as const }
}
export function fieldChoices(
  columns: readonly ImportColumn[],
  fields: readonly Field[],
  names: Record<
    'title' | 'id' | 'code' | 'parent' | 'owner' | 'schedule',
    string
  >,
) {
  const builtins = [
    { id: '__title', name: names.title },
    { id: '__id', name: names.id },
    { id: '__code', name: names.code },
    { id: '__parent', name: names.parent },
    { id: '__assignees', name: names.owner },
    { id: '__schedule', name: names.schedule },
  ]
  // Custom fields take precedence over a built-in with the same ID.
  const targets = new Map(
    [...builtins, ...fields].map((field) => [field.id, field]),
  )
  for (const { target, targetName, status } of columns) {
    if (
      target !== undefined &&
      target !== '' &&
      targetName !== undefined &&
      targetName !== '' &&
      status === 'matched' &&
      !targets.has(target)
    )
      targets.set(target, { id: target, name: targetName })
  }
  return Array.from(targets.values())
}

export function availableTargets(
  columns: readonly ImportColumn[],
  index: number,
  mode: ImportMode,
  targets: readonly { id: string; name: string }[],
  customCode = false,
) {
  const taken = new Set(columns.filter((c) => c.index !== index).map(targetOf))
  return targets.filter(
    ({ id }) =>
      !taken.has(id) &&
      (mode === 'update' ||
        (id !== '__id' && (customCode || id !== '__code'))) &&
      id !== '__status' &&
      id !== '__type',
  )
}

export function mapping(
  columns: readonly ImportColumn[],
  changed: number,
  value: string,
): ImportMapping[] {
  return columns.map((column) => {
    const { index } = column
    const target = index === changed ? value : targetOf(column)
    if (target === undefined) return { index }
    return target ? { index, target } : { index, ignored: true }
  })
}

export function previewCount(mode: ImportMode, preview: ImportPreview) {
  return mode === 'create' ? preview.creatableRows : preview.updatableRows
}
export function applyInput(session: ImportSession, preview: ImportPreview) {
  if (
    preview.previewHash === undefined ||
    preview.previewHash === '' ||
    !/^[0-9a-f]{64}$/.test(preview.previewHash) ||
    preview.importId !== session.id ||
    preview.mappingRevision !== session.mappingRevision ||
    preview.columnErrors.length ||
    !previewCount(session.mode, preview) ||
    started(session)
  )
    return
  return { id: session.id, previewHash: preview.previewHash }
}

export function started(session: ImportSession) {
  return session.status !== 'pending' || session.queuedAt !== undefined
}
export function running(session: ImportSession) {
  return session.status === 'pending' || session.status === 'running'
}
export function processed(session: ImportSession) {
  return (
    session.createdRows +
    session.updatedRows +
    session.unchangedRows +
    session.failedRows +
    session.skippedRows
  )
}
