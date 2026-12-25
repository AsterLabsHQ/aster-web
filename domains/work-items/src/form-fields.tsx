import { useMessages } from '@aster/i18n/work-items'
import { kindOf } from './fields'
import type { FieldControlProps } from './fields/kind'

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
}: Omit<FieldControlProps, 'label'>) {
  const t = useMessages()
  const { name, required, type } = field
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
