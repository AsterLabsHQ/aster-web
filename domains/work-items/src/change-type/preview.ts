import type { RecordCreateForm, RecordField, RecordType } from '../record/api'
import {
  describeField,
  fieldPrefix,
  toRecordChange,
} from '../record/definition'
import { rulesOn } from '../record/conditions'
import type { FieldValues } from '../values'
import type { FieldMapping, TypeInput, TypePreview } from './api'
import { issueText } from './texts'

type Field = Pick<RecordField, 'id' | 'kind' | 'name'>
export function previewOf(preview: TypePreview) {
  const kept = preview.fields.filter(
    ({ targetFieldId }) => targetFieldId !== null,
  )
  const lost = preview.fields.filter(
    ({ targetFieldId }) => targetFieldId === null,
  )
  const links = new Map<string, number>()
  for (const { relationId, count } of preview.droppedLinks)
    links.set(relationId, (links.get(relationId) ?? 0) + count)
  const reasons = new Set(preview.issues.map(({ code }) => issueText(code)))
  if (
    preview.action === 'blocked' &&
    reasons.size === 0 &&
    preview.missingFieldIds.length === 0
  )
    reasons.add('changeTypeBlocked')
  return { kept, lost, links, reasons: [...reasons] }
}

export function targetsFor(
  source: Field,
  targets: readonly RecordField[],
  preview: TypePreview,
  input: Pick<TypeInput, 'values' | 'fieldMappings'>,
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

export type Choices = Pick<
  TypeInput,
  'targetWorkflowId' | 'targetStatusId' | 'fieldMappings'
>
export function previewInput(
  type: RecordType,
  expectedRevision: string,
  choices: Choices,
  form: RecordCreateForm,
  changed: FieldValues,
): TypeInput | undefined {
  const change = toRecordChange(
    { record: { status: '' }, fields: form.fields },
    type,
    { values: changed },
  )
  if (!change || change === 'moved') return
  const values: NonNullable<TypeInput['values']> = {}
  for (const [id, value] of Object.entries(change.values ?? {}))
    if (value !== null) values[id] = value
  const { fieldMappings, ...workflow } = choices
  return {
    targetTypeId: type.id,
    expectedRevision,
    ...workflow,
    ...(fieldMappings?.length && { fieldMappings }),
    ...(Object.keys(values).length > 0 && { values }),
  }
}

// Only the exact input sent to the server can be paired with its hash.
export function confirmation(input: TypeInput, preview: TypePreview) {
  if (
    preview.action !== 'change' ||
    !preview.previewHash ||
    preview.missingFieldIds.length > 0
  )
    return
  return { ...input, previewHash: preview.previewHash }
}

// The preview knows which values survived the mapping. Keep editors open for
// what was entered even when the next preview no longer lists it as missing.
export function questions(
  form: RecordCreateForm,
  type: RecordType,
  preview: TypePreview,
  current: FieldValues,
  clearing?: string,
) {
  const rules = rulesOn((id) => {
    const value = current.get(fieldPrefix + id)
    if (value?.kind === 'ids') return value.ids[0]
    if (value?.kind === 'flag') return value.on
    return undefined
  })
  // The preview supplies the missing fields after mapping. Creation defaults
  // cannot tell us the values the server mapped, so only reconsider a
  // condition when its deciding field was edited here.
  const edited = (id: string | undefined) =>
    id !== undefined && current.has(fieldPrefix + id)
  return form.fields.flatMap((field) => {
    const missing = preview.missingFieldIds.includes(field.id)
    if (field.readOnly || field.kind === 'formula') return []
    if (
      (!missing && !edited(field.id) && clearing !== fieldPrefix + field.id) ||
      (edited(field.visibleWhen?.fieldId) && rules.hidden(field)) ||
      (edited(field.readOnlyWhen?.fieldId) && rules.locked(field))
    )
      return []
    const described = describeField(field, type, { values: {} })
    return described ? [{ ...described.shown, required: true }] : []
  })
}
