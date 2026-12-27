import { useMessages } from '@aster/i18n/project-settings'
import { Description, Input, Select, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Relation } from '../api'
import { longestName, nameProblem } from '../limits'
import { editOf } from '../edit-of'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { plannedType, sprintOf } from '../types/sprint'
import { isComplete, putRelation, relationOf, valuesOf } from './form'
import { LimitChoice } from './limit'

// Makes a new relation, or changes the one that it gets.
export function RelationDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<Relation>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const { types } = definition
  const { item: relation } = dialog
  const [values, setValues] = useState(() => valuesOf(relation))
  const { sourceTypeId, targetTypeId, reverseName, hierarchy } = values
  const nameOf = (typeId: string) => types.find(({ id }) => id === typeId)?.name
  const source = nameOf(sourceTypeId)
  const target = nameOf(targetTypeId)
  const problem = nameProblem(reverseName)
  const sprints = relation && sprintOf(definition, relation.id)
  const changed = relationOf(values, relation, newId)
  // Nobody can make items of the others any more.
  const choicesFor = (typeId: string) =>
    types
      .filter(({ id, disabled }) => disabled !== true || id === typeId)
      .map(({ id, name }) => ({ value: id, label: name }))
  const commit = () =>
    editOf(
      relation,
      (now: Definition) => now.relations,
      (now, before) => putRelation(now, relationOf(values, before, newId)),
    )
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('relationNew')}
      nameLabel={t('relationName')}
      values={values}
      onChange={setValues}
      invalid={
        !isComplete(values) || source === undefined || target === undefined
      }
      problem={
        // Otherwise the sprints would lose their items.
        sprints && plannedType(changed, sprints.id) === undefined
          ? t('relationSprintLimit', { type: sprints.name })
          : undefined
      }
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <Select
            label={t('relationFrom')}
            placeholder={t('relationTypeNone')}
            options={choicesFor(sourceTypeId)}
            value={source === undefined ? '' : sourceTypeId}
            disabled={pending}
            error={
              tried && source === undefined
                ? t('relationTypeMissing')
                : undefined
            }
            onValueChange={(next) => {
              setValues({ ...values, sourceTypeId: next })
            }}
          />
          <Select
            label={t('relationTo')}
            placeholder={t('relationTypeNone')}
            options={choicesFor(targetTypeId)}
            value={target === undefined ? '' : targetTypeId}
            disabled={pending}
            error={
              tried && target === undefined
                ? t('relationTypeMissing')
                : undefined
            }
            onValueChange={(next) => {
              setValues({ ...values, targetTypeId: next })
            }}
          />
          <Input
            label={t('relationReverse')}
            value={reverseName}
            onChange={(next) => {
              setValues({ ...values, reverseName: next })
            }}
            error={
              tried && problem
                ? problem === 'missing'
                  ? t('fieldNameMissing')
                  : t('textMost', { most: longestName })
                : undefined
            }
          />
          <Switch
            label={t('relationParent')}
            description={t('relationParentDetail')}
            checked={hierarchy}
            disabled={pending}
            onCheckedChange={(next) => {
              setValues({ ...values, hierarchy: next })
            }}
          />
          {!hierarchy && source !== undefined && target !== undefined && (
            <>
              <LimitChoice
                label={t('relationMost', { one: source, others: target })}
                value={values.sourceMax}
                disabled={pending}
                onChange={(sourceMax) => {
                  setValues({ ...values, sourceMax })
                }}
              />
              <LimitChoice
                label={t('relationMost', { one: target, others: source })}
                value={values.targetMax}
                disabled={pending}
                onChange={(targetMax) => {
                  setValues({ ...values, targetMax })
                }}
              />
            </>
          )}
          {source !== undefined &&
            target !== undefined &&
            values.name.trim() !== '' &&
            reverseName.trim() !== '' && (
              <Description>
                {t('relationPreview', {
                  from: source,
                  name: values.name.trim(),
                  to: target,
                  reverse: reverseName.trim(),
                })}
              </Description>
            )}
        </>
      )}
    </PartDialog>
  )
}
