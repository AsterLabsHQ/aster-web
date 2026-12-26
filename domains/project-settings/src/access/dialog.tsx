import { useMessages } from '@aster/i18n/project-settings'
import { RadioGroup } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { EditDialog } from '../edit-dialog'
import { editOf } from '../edit-of'
import { kindOf } from '../fields/kinds'
import { fieldsOf } from '../forms/asked'
import { PartChoice } from '../part-choice'
import { fittingRoles } from '../roles/fitting'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import {
  limitFields,
  openLimits,
  putAccess,
  valuesOf,
  withLimit,
  type Limit,
} from './form'
import { audienceOf, audiences, isNarrow, lookOfAudience } from './kinds'
import { LimitEditor } from './limit-editor'

// Who sees the items of a type, and which of its fields are for some people only.
export function AccessDialog({
  type,
  dialog,
  definition,
  save,
}: {
  readonly type: ItemType
  readonly dialog: TypeDialog
  readonly definition: Definition
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [values, setValues] = useState(() => valuesOf(type))
  const { participants, limits } = values
  const fields = fieldsOf(definition, type)
  const roles = fittingRoles(definition, [type], [])
  const open = openLimits(values)
  const commit = () =>
    editOf(
      type,
      (now: Definition) => now.types,
      (now) => putAccess(now, type.id, values),
    )
  function limitIn(limit: Limit, tried: boolean, pending: boolean) {
    const field = fields.find(({ id }) => id === limit.id)
    return (
      field && (
        <LimitEditor
          key={limit.id}
          field={field}
          limit={limit}
          roles={roles}
          error={tried && open.includes(limit) ? t('accessNobody') : undefined}
          disabled={pending}
          onChange={(next) => {
            setValues(withLimit(values, next))
          }}
        />
      )
    )
  }
  return (
    <EditDialog
      dialog={dialog}
      title={t('accessEdit', { type: type.name })}
      values={values}
      invalid={open.length > 0}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <RadioGroup
            label={t('accessItems')}
            value={audienceOf(participants)}
            disabled={pending}
            options={audiences.map((audience) => ({
              value: audience,
              label: t(lookOfAudience(audience).name),
              description: t(lookOfAudience(audience).detail),
            }))}
            onValueChange={(audience) => {
              setValues({ ...values, participants: isNarrow(audience) })
            }}
          />
          <PartChoice
            label={t('accessFields')}
            placeholder={t('accessFieldsNone')}
            parts={fields.map(({ id, name, kind }) => ({
              id,
              name,
              icon: kindOf(kind).icon,
            }))}
            value={limits.map(({ id }) => id)}
            disabled={pending || fields.length === 0}
            onChange={(fieldIds) => {
              setValues(limitFields(values, fieldIds, type.fieldBindings))
            }}
          />
          {limits.map((limit) => limitIn(limit, tried, pending))}
        </>
      )}
    </EditDialog>
  )
}
