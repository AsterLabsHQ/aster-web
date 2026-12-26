import { useMessages } from '@aster/i18n/work-items'
import { FormValue } from '@aster/ui'
import { kindOf, useFieldReading } from './fields'
import { drawn } from './fields/drawn'
import type { FieldControlProps } from './fields/kind'

type FormFieldProps = Omit<FieldControlProps, 'label'>

// Another field closed this one. People see what it holds.
function LockedField({
  field,
  value,
  page,
  people,
}: Pick<FormFieldProps, 'field' | 'value' | 'page' | 'people'>) {
  const t = useMessages()
  const reading = useFieldReading(page.today, people)
  const display = kindOf(field.type).display(value, reading)
  return (
    <FormValue label={field.name} emptyText={t('formEmpty')}>
      {display ? drawn(display) : value?.kind === 'text' && value.text}
    </FormValue>
  )
}

// One field of a form in a dialog. The caller keeps its value.
export function FormField({
  field,
  value,
  error,
  focusRequest,
  page,
  people,
  mentions,
  onChange,
}: FormFieldProps) {
  const t = useMessages()
  const { name, required, readOnly, type } = field
  if (readOnly === true)
    return (
      <LockedField field={field} value={value} page={page} people={people} />
    )
  return kindOf(type).control({
    field,
    value,
    label: required === true ? name : t('stepOptional', { field: name }),
    error,
    focusRequest,
    page,
    people,
    mentions,
    onChange,
  })
}
