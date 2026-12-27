import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { FormValue, Select } from '@aster/ui'
import type { RecordField } from '../record/api'
import { fieldSummary, targetsFor, type FieldResult } from './preview'

export function TransferFields({
  sources,
  targets,
  fields,
  input,
  busy,
  setMapping,
}: {
  sources: readonly RecordField[]
  targets: readonly RecordField[]
  fields: readonly FieldResult[]
  input: Parameters<typeof targetsFor>[3]
  busy: boolean
  setMapping: (source: string, target: string) => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const { kept, lost } = fieldSummary(fields)
  function list(words: string[]) {
    return new Intl.ListFormat(locale).format(words)
  }
  function source(id: string) {
    return sources.find((field) => field.id === id)
  }
  function sourceName(id: string) {
    return source(id)?.name ?? t('changeTypeField')
  }
  function mappingFor({ sourceFieldId, targetFieldId }: FieldResult) {
    const field = source(sourceFieldId)
    const mapping = input.fieldMappings?.find(
      (one) => one.sourceFieldId === sourceFieldId,
    )
    if (!field || (targetFieldId !== null && !mapping)) return null
    const options = targetsFor(field, targets, { fields }, input)
    if (!options.length && !mapping) return null
    return (
      <Select
        key={sourceFieldId}
        label={t('changeTypeKeep', { field: field.name })}
        value={mapping?.targetFieldId ?? ''}
        disabled={busy}
        options={[
          { value: '', label: t('changeTypeDrop') },
          ...options.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        onValueChange={(id) => {
          setMapping(sourceFieldId, id)
        }}
      />
    )
  }
  return (
    <>
      {kept.length > 0 && (
        <FormValue label={t('changeTypeKept')} emptyText={t('gridBlank')}>
          {list(kept.map(({ sourceFieldId }) => sourceName(sourceFieldId)))}
        </FormValue>
      )}
      {lost.length > 0 && (
        <FormValue label={t('changeTypeLost')} emptyText={t('gridBlank')}>
          {list(lost.map(({ sourceFieldId }) => sourceName(sourceFieldId)))}
        </FormValue>
      )}
      {fields.map(mappingFor)}
    </>
  )
}
