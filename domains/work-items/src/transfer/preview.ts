import type { RecordField } from '../record/api'

export type FieldMapping = { sourceFieldId: string; targetFieldId: string }
export type FieldResult = {
  readonly sourceFieldId: string
  readonly targetFieldId: string | null
}
type Field = Pick<RecordField, 'id' | 'kind' | 'name'>

export function fieldSummary(fields: readonly FieldResult[]) {
  const kept = fields.filter(({ targetFieldId }) => targetFieldId !== null)
  const lost = fields.filter(({ targetFieldId }) => targetFieldId === null)
  return { kept, lost }
}

export function targetsFor(
  source: Field,
  targets: readonly RecordField[],
  preview: { readonly fields: readonly FieldResult[] },
  input: {
    values?: Readonly<Record<string, unknown>>
    fieldMappings?: readonly FieldMapping[]
  },
) {
  const used = new Set(Object.keys(input.values ?? {}))
  for (const { sourceFieldId, targetFieldId } of [
    ...preview.fields,
    ...(input.fieldMappings ?? []),
  ])
    if (sourceFieldId !== source.id && targetFieldId !== null)
      used.add(targetFieldId)
  return targets.filter(
    ({ id, kind, readOnly }) =>
      kind === source.kind && !readOnly && !used.has(id),
  )
}

export function remap(
  mappings: readonly FieldMapping[],
  sourceFieldId: string,
  targetFieldId: string,
) {
  const others = mappings.filter(
    (field) => field.sourceFieldId !== sourceFieldId,
  )
  return targetFieldId === ''
    ? others
    : [...others, { sourceFieldId, targetFieldId }]
}

// Only the exact input sent to the server can be paired with its hash.
export function confirmation<Input extends object>(
  input: Input,
  preview: {
    readonly previewHash?: string
    readonly missingFieldIds: readonly string[]
  },
  allowed: boolean,
) {
  if (
    !allowed ||
    preview.previewHash === undefined ||
    preview.previewHash === '' ||
    preview.missingFieldIds.length
  )
    return
  return { ...input, previewHash: preview.previewHash }
}
