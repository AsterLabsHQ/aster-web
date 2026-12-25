import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Edit, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { EditDialog } from '../edit-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { AskedFields } from './asked'
import { putCreateForm } from './edit'
import { askable, brokenConditions, formOf, valuesOf } from './form'

// What a new item of a type asks for.
export function NewItemDialog({
  type,
  dialog,
  definition,
  newId,
  save,
}: {
  readonly type: ItemType
  readonly dialog: Omit<PartDialogProps<ItemType>, 'item' | 'published'>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const labels = useSelectLabels()
  const [values, setValues] = useState(() => valuesOf(definition, type))
  const { own, asked, roleIds } = values
  const fields = askable(definition, type)
  const [broken] = brokenConditions(fields, type, values)
  const roles = definition.roles
    .filter(({ id }) => type.roleIds.includes(id))
    .map(({ id, name }) => choiceOf(id, name))
  function commit(): Edit {
    const next = formOf(values, definition, type, newId)
    return (now) => putCreateForm(now, type.id, next)
  }
  return (
    <EditDialog
      dialog={dialog}
      title={t('newItemEdit', { type: type.name })}
      values={values}
      invalid={broken !== undefined}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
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
              type={type}
              fields={fields}
              asked={asked}
              error={
                tried && broken
                  ? t('conditionBroken', {
                      name:
                        fields.find(({ id }) => id === broken.id)?.name ??
                        broken.id,
                    })
                  : undefined
              }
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
