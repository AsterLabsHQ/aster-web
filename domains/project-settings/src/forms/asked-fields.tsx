import { useMessages } from '@aster/i18n/project-settings'
import type { Field, ItemType } from '../api'
import { remainingFields } from '../choices'
import { deciders, firstAsked, hasNeedChoice, type Asked } from './asked'
import { AskedRow } from './asked-row'
import { OrderedEditor } from '../ordered-editor'

// The fields that a form asks for, in their order, and which of them it needs.
export function AskedFields({
  hasRules = false,
  type,
  fields,
  asked,
  isFixed,
  disabled,
  error,
  onChange,
}: {
  // Other fields can also show or close one.
  readonly hasRules?: boolean
  readonly type: ItemType
  // Those that a person can fill in.
  readonly fields: readonly Field[]
  readonly asked: readonly Asked[]
  // The form cannot do without it.
  readonly isFixed?: (fieldId: string) => boolean
  readonly disabled: boolean
  readonly error?: string | undefined
  readonly onChange: (asked: readonly Asked[]) => void
}) {
  const t = useMessages()
  return (
    <OrderedEditor
      label={t('askedFields')}
      disabled={disabled}
      items={asked}
      nameOf={({ id }) => fields.find((field) => field.id === id)?.name ?? id}
      isFixed={({ id }) => isFixed?.(id) === true}
      canFocusItem={({ id }) =>
        hasNeedChoice(
          type,
          fields.find((field) => field.id === id),
          id,
        )
      }
      onChange={onChange}
      picker={{
        label: t('askedAdd'),
        choices: remainingFields(fields, asked),
        newItem: (id) => firstAsked(type, id),
        error,
      }}
      renderItem={(controls) => (
        <AskedRow
          hasRules={hasRules}
          controls={controls}
          type={type}
          field={fields.find(({ id }) => id === controls.item.id)}
          // A decider has to be there for the person who fills in the form.
          fields={deciders(fields, type, asked, controls.item.id)}
          disabled={disabled}
        />
      )}
    />
  )
}
