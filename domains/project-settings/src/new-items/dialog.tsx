import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { editOf } from '../edit-of'
import { EditDialog } from '../edit-dialog'
import { askable, askedProblem, isNeeded } from '../forms/asked'
import { AskedFields } from '../forms/asked-fields'
import { newItemSlot, putForm } from '../forms/edit'
import { askedProblemText } from '../forms/words'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import { formOf, valuesOf } from './form'

// What a new item of a type asks for.
export function NewItemDialog({
  type,
  dialog,
  definition,
  newId,
  save,
}: {
  readonly type: ItemType
  readonly dialog: TypeDialog
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const labels = useSelectLabels()
  const [values, setValues] = useState(() => valuesOf(definition, type))
  const { own, asked, roleIds } = values
  const fields = askable(definition, type)
  const broken = own ? askedProblem(fields, type, asked) : undefined
  const roles = definition.roles
    .filter(({ id }) => type.roleIds.includes(id))
    .map(({ id, name }) => choiceOf(id, name))
  const commit = () =>
    editOf(
      type,
      (now: Definition) => now.types,
      (now, before) =>
        before &&
        putForm(
          now,
          before.id,
          newItemSlot,
          formOf(values, now, before, newId),
        ),
    )
  return (
    <EditDialog
      dialog={dialog}
      title={t('newItemEdit', { type: type.name })}
      values={values}
      problem={
        broken &&
        askedProblemText(
          t,
          broken.kind,
          fields.find(({ id }) => id === broken.asked.id)?.name ??
            broken.asked.id,
        )
      }
      commit={commit}
      save={save}
    >
      {({ pending }) => (
        <>
          <Switch
            label={t('newItemOwn')}
            description={own ? undefined : t('newItemOwnDetail')}
            checked={own}
            disabled={pending}
            onCheckedChange={(next) => {
              setValues({ ...values, own: next })
            }}
          />
          {own && (
            <AskedFields
              hasRules
              type={type}
              fields={fields}
              asked={asked}
              isFixed={(fieldId) => isNeeded(type, fieldId)}
              disabled={pending}
              onChange={(next) => {
                setValues({ ...values, asked: next })
              }}
            />
          )}
          {own && roles.length > 0 && (
            <SearchSelect
              multiple
              allowClear
              label={t('newItemRoles')}
              placeholder={t('newItemRolesNone')}
              items={roles}
              value={roles.filter(({ id }) => roleIds.includes(id))}
              disabled={pending}
              labels={labels}
              onValueChange={(choices) => {
                setValues({ ...values, roleIds: choices.map(({ id }) => id) })
              }}
            />
          )}
        </>
      )}
    </EditDialog>
  )
}
