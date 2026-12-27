import { useMessages } from '@aster/i18n/project-settings'
import { Description, RadioGroup } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { fieldsOf } from '../bindings'
import { EditDialog } from '../edit-dialog'
import { editOf } from '../edit-of'
import { kindOf } from '../fields/kinds'
import { PartChoice } from '../part-choice'
import { fittingRoles } from '../roles/fitting'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import { GroupStatus, useGroupDirectory, WhoChoice } from '../who-choice'
import {
  limitFields,
  openLimits,
  putAccess,
  ruleChoices,
  valuesOf,
  withLimit,
  type Limit,
} from './form'
import { audienceOf, audiences, isNarrow, lookOfAudience } from './kinds'
import { LimitEditor } from './limit-editor'

// Who sees the items of a type, and which of its fields are for some people only.
export function AccessDialog({
  api,
  projectId,
  type,
  dialog,
  definition,
  save,
}: {
  readonly type: ItemType
  readonly dialog: TypeDialog
  readonly definition: Definition
} & Pick<SectionProps, 'save' | 'api' | 'projectId'>) {
  const t = useMessages()
  const directory = useGroupDirectory(api, projectId)
  const [values, setValues] = useState(() => valuesOf(type))
  const { participants, limits } = values
  const fields = fieldsOf(definition, type)
  const roles = fittingRoles(definition, [type], [])
  const open = openLimits(values)
  const rules = ruleChoices(values, type)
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
          directory={directory}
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
      invalid={open.length > 0 || rules.some(({ missing }) => missing)}
      blocked={directory.state !== 'ready'}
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
          <GroupStatus directory={directory} />
          <WhoChoice
            directory={directory}
            label={t('accessItemGroups')}
            placeholder={t('accessUnrestricted')}
            groups={values.groups}
            disabled={pending}
            onChange={(groups) => {
              setValues({ ...values, groups })
            }}
          />
          <Description>{t('accessItemGroupsDetail')}</Description>
          {rules.map(({ id, name, groups, missing }) => (
            <WhoChoice
              key={id}
              directory={directory}
              label={t('accessRuleGroups', { name })}
              placeholder={t('accessUnrestricted')}
              groups={groups}
              disabled={pending}
              error={tried && missing ? t('accessRuleNeedsGroup') : undefined}
              onChange={(chosen) => {
                setValues({
                  ...values,
                  rules: values.rules.map((rule) =>
                    rule.id === id ? { ...rule, groups: chosen } : rule,
                  ),
                })
              }}
            />
          ))}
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
          {limits.length > 0 && (
            <Description>{t('accessFieldGroupsDetail')}</Description>
          )}
          {limits.map((limit) => limitIn(limit, tried, pending))}
        </>
      )}
    </EditDialog>
  )
}
