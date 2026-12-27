import { useMessages } from '@aster/i18n/project-settings'
import { Description, RadioGroup, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { editOf } from '../edit-of'
import { kindOf } from '../fields/kinds'
import { savedGroups as savedIds } from '../groups'
import { PartChoice } from '../part-choice'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { putType } from './edit'
import { fieldChoices, typeOf, typeValuesIn, valuesOf } from './form'
import { allKinds, lookOfKind } from './kinds'
import {
  selectionFields,
  selectionIn,
  selectionOf,
  selectionProblem,
} from './selection'
import { hasNodes, mostSprintRelations, sprintChoices } from './sprint'
import { WorkflowEditor } from './workflow-editor'

// Makes a new type, or changes the one that it gets.
export function TypeDialog({
  dialog,
  definition,
  api,
  projectId,
  save,
}: {
  readonly dialog: PartDialogProps<ItemType>
  readonly definition: Definition
} & Pick<SectionProps, 'save' | 'api' | 'projectId'>) {
  const t = useMessages()
  const { item: type, published } = dialog
  const [opened] = useState(() => valuesOf(definition, type))
  const [entered, setValues] = useState(opened)
  const values = typeValuesIn(opened, entered, valuesOf(definition, type))
  const [initial, setInitial] = useState(values.fieldIds)
  const latest = type?.fieldBindings.map(({ fieldId }) => fieldId) ?? []
  const fieldIds = savedIds({ initial, ids: values.fieldIds }, latest)
  const fields = type ? selectionFields(definition, type, fieldIds) : []
  const current = selectionOf(type)
  const [reviewed, setReviewed] = useState(current)
  const { value, conflict } = selectionIn(reviewed, values, current)
  const workflows = definition.workflows.filter(
    ({ id }) => type?.workflowIds.includes(id) === true,
  )
  const problem = selectionProblem(value, fields, workflows)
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
  function saveType(now: Definition, before: ItemType | undefined) {
    const next = selectionIn(reviewed, values, selectionOf(before))
    if (next.conflict) return undefined
    return putType(
      now,
      typeOf(
        {
          ...typeValuesIn(
            opened,
            { ...entered, sprintRelationIds: chosen },
            valuesOf(now, before),
          ),
          ...next.value,
        },
        before,
        api.newId,
      ),
      savedIds(
        { initial, ids: values.fieldIds },
        before?.fieldBindings.map(({ fieldId }) => fieldId),
      ),
    )
  }
  const commit = () => editOf(type, (now: Definition) => now.types, saveType)
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('typeNew')}
      values={values}
      onChange={setValues}
      invalid={unfilled || conflict || problem !== undefined}
      problem={conflict ? t('workflowRuleConflict') : undefined}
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
            value={fieldIds}
            disabled={pending}
            onChange={(next) => {
              setInitial(latest)
              setValues({ ...values, fieldIds: next })
            }}
          />
          {(workflows.length > 0 ||
            value.workflowSelectionRules.length > 0 ||
            conflict) && (
            <WorkflowEditor
              api={api}
              projectId={projectId}
              fields={fields}
              workflows={workflows}
              value={value}
              currentFields={
                conflict && type
                  ? selectionFields(definition, type, latest)
                  : fields
              }
              conflict={conflict ? current : undefined}
              problem={tried ? problem : undefined}
              disabled={pending}
              onChange={(next) => {
                if (!conflict) setReviewed(current)
                setValues({ ...values, ...next })
              }}
              onResolve={(keepMine) => {
                setReviewed(current)
                setValues(
                  keepMine
                    ? { ...values, ...value }
                    : {
                        ...values,
                        workflowId: current.workflowId,
                        workflowSelectionRules:
                          current.workflowSelectionRules ?? [],
                      },
                )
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
