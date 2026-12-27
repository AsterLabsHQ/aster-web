import { useMessages } from '@aster/i18n/bulk'
import {
  Checkbox,
  Description,
  FormGroup,
  IconButton,
  SearchSelect,
} from '@aster/ui'
import { fieldIcon, kindOf } from '../fields'
import { FormField } from '../form-fields'
import { usePickerLabels } from '../picker-labels'
import { toMention } from '../record/members'
import type { WorkItemField } from '../types'
import type { useFieldForm } from '../use-field-form'
import type { ActiveList } from './context'

export function editableFields({ schema }: ActiveList) {
  return schema.fields.filter(
    (field) =>
      field.readOnly !== true &&
      !(field.required === true && kindOf(field.type).place === 'files'),
  )
}

export function FieldPicker({
  list,
  ids,
  choose,
}: {
  list: ActiveList
  ids: readonly string[]
  choose: (field: WorkItemField) => void
}) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const available = editableFields(list).filter(
    (field) => !ids.includes(field.id),
  )
  function option(field: WorkItemField) {
    return {
      kind: 'option' as const,
      id: field.id,
      label: field.name,
      icon: fieldIcon(field, list.schema.roles),
    }
  }
  const choices = available.map(option)
  return (
    choices.length > 0 && (
      <SearchSelect
        label={t('bulkAddField')}
        labels={labels}
        placeholder={t('bulkChoose')}
        items={choices}
        value={null}
        onValueChange={(field) => {
          const selected = available.find((one) => one.id === field?.id)
          if (selected) choose(selected)
        }}
      />
    )
  )
}

type FieldProps = {
  list: ActiveList
  field: WorkItemField
  form: ReturnType<typeof useFieldForm>
  cleared: boolean
  change: (cleared: boolean) => void
  remove: () => void
}

export function FieldEdit({
  list,
  field,
  form,
  cleared,
  change,
  remove,
}: FieldProps) {
  const t = useMessages()
  const { name, id, type } = field
  const files = kindOf(type).place === 'files'
  return (
    <FormGroup
      label={name}
      action={
        <IconButton
          icon="X"
          label={t('bulkRemove', { name })}
          onClick={remove}
        />
      }
    >
      {(field.required !== true || cleared) && (
        <Checkbox
          label={t('bulkEmpty')}
          checked={cleared}
          onCheckedChange={change}
        />
      )}
      {files ? (
        <Description>{t('bulkClearOnly')}</Description>
      ) : (
        !cleared && (
          <FormField
            field={{ ...field, required: true }}
            value={form.values.get(id)}
            page={list.page}
            people={list.schema.people}
            mentions={list.members.map(toMention)}
            focusRequest={form.focusOf(field)}
            error={form.errorOf({ ...field, required: true })}
            onChange={(value) => {
              form.change(id, value)
            }}
          />
        )
      )}
    </FormGroup>
  )
}
