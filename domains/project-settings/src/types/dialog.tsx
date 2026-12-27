import { useMessages } from '@aster/i18n/project-settings'
import { Description, RadioGroup, Select, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { editOf } from '../edit-of'
import { kindOf } from '../fields/kinds'
import { PartChoice } from '../part-choice'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { putType } from './edit'
import { fieldChoices, typeOf, valuesOf } from './form'
import { allKinds, lookOfKind } from './kinds'
import { hasNodes, mostSprintRelations, sprintChoices } from './sprint'

// Makes a new type, or changes the one that it gets.
export function TypeDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<ItemType>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const { item: type, published } = dialog
  const [values, setValues] = useState(() => valuesOf(definition, type))
  const workflows = definition.workflows.filter(
    ({ id }) => type?.workflowIds.includes(id) === true,
  )
  const { sprint, sprintRelationIds } = values
  const relations = sprintChoices(definition, type?.id, sprintRelationIds)
  const chosen = sprintRelationIds.filter((id) =>
    relations.some((one) => one.id === id),
  )
  // A new type has no relations yet, and a task belongs to another item.
  const plans = type !== undefined && values.kind === 'item'
  const nodes = type !== undefined && hasNodes(definition, type)
  const missing = nodes
    ? 'typeSprintNodes'
    : relations.length === 0
      ? 'typeSprintNoRelation'
      : undefined
  const unfilled =
    plans &&
    sprint &&
    (nodes || chosen.length === 0 || chosen.length > mostSprintRelations)
  const commit = () =>
    editOf(
      type,
      (now: Definition) => now.types,
      (now, before) =>
        putType(
          now,
          typeOf({ ...values, sprintRelationIds: chosen }, before, newId),
          values.fieldIds,
        ),
    )
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('typeNew')}
      values={values}
      onChange={setValues}
      invalid={unfilled}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <RadioGroup
            label={t('typePlace')}
            value={values.kind}
            // Its items stand below others or not, so this stays.
            disabled={pending || published}
            options={allKinds.map((kind) => ({
              value: kind,
              label: t(lookOfKind(kind).name),
              description: t(lookOfKind(kind).detail),
            }))}
            onValueChange={(kind) => {
              setValues({ ...values, kind })
            }}
          />
          <PartChoice
            label={t('fields')}
            placeholder={t('typeFieldsNone')}
            parts={fieldChoices(definition, type).map(({ id, name, kind }) => ({
              id,
              name,
              icon: kindOf(kind).icon,
            }))}
            value={values.fieldIds}
            disabled={pending}
            onChange={(fieldIds) => {
              setValues({ ...values, fieldIds })
            }}
          />
          {workflows.length > 1 && (
            <Select
              label={t('typeWorkflow')}
              disabled={pending}
              options={workflows.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              value={values.workflowId}
              onValueChange={(workflowId) => {
                setValues({ ...values, workflowId })
              }}
            />
          )}
          <Switch
            label={t('typeOffered')}
            description={t('typeOfferedDetail')}
            checked={values.offered}
            disabled={pending}
            onCheckedChange={(offered) => {
              setValues({ ...values, offered })
            }}
          />
          {plans && (
            <Switch
              label={t('typeSprint')}
              description={t('typeSprintDetail')}
              checked={sprint}
              disabled={pending}
              // Whoever has it can always switch it off.
              unavailable={!sprint && missing ? t(missing) : undefined}
              onCheckedChange={(next) => {
                const [only, ...others] = relations
                setValues({
                  ...values,
                  sprint: next,
                  sprintRelationIds:
                    next && only && others.length === 0 ? [only.id] : chosen,
                })
              }}
            />
          )}
          {plans && sprint && !nodes && (
            <PartChoice
              label={t('typeSprintRelations')}
              placeholder={t('typeSprintChoose')}
              parts={relations}
              value={chosen}
              disabled={pending}
              error={
                tried && unfilled
                  ? t(
                      chosen.length === 0
                        ? 'typeSprintMissing'
                        : 'typeSprintMany',
                    )
                  : undefined
              }
              onChange={(ids) => {
                setValues({ ...values, sprintRelationIds: ids })
              }}
            />
          )}
          {plans && sprint && (
            <Description>
              {t(nodes ? 'typeSprintNodes' : 'typeSprintStatus')}
            </Description>
          )}
        </>
      )}
    </PartDialog>
  )
}
