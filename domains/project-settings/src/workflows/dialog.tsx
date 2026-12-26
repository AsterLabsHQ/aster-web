import { useMessages } from '@aster/i18n/project-settings'
import { Description, RadioGroup, Select } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Edit, Workflow } from '../api'
import { longestName } from '../limits'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { TypeChoice } from '../type-choice'
import { putWorkflow } from './edit'
import { movesOf, problemsOf, valuesOf, withStatuses, workflowOf } from './form'
import { allStages, kindOf, stageText, workflowKinds } from './kinds'
import { LimitsEditor } from './limits-editor'
import { mostMoves, unreachable } from './moves'
import { MovesEditor } from './moves-editor'
import { StatusesEditor, useStatusName } from './statuses'

// Makes a new workflow, or changes the one that it gets.
export function WorkflowDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<Workflow>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const nameOf = useStatusName()
  const { item: workflow } = dialog
  const [values, setValues] = useState(() =>
    valuesOf(
      definition,
      workflow,
      allStages.map((category) => ({
        id: newId(),
        name: t(stageText(category)),
        category,
      })),
    ),
  )
  const problems = problemsOf(values)
  const { statuses, initialId, nodes } = values
  function movesError() {
    if (problems.has('moves')) return t('movesMost', { most: mostMoves })
    if (!problems.has('unreachable')) return undefined
    const lost = unreachable(statuses, movesOf(values), initialId).at(0)
    return (
      lost &&
      t('movesMissing', { name: nameOf(lost, statuses.indexOf(lost) + 1) })
    )
  }
  function commit(): Edit {
    const next = workflowOf(values, workflow, newId, t('flowFirst'))
    return (now) => putWorkflow(now, next, new Set(values.typeIds))
  }
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('workflowNew')}
      values={values}
      onChange={setValues}
      invalid={problems.size > 0}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <TypeChoice
            types={definition.types}
            value={values.typeIds}
            disabled={pending}
            onChange={(typeIds) => {
              setValues({ ...values, typeIds })
            }}
          />
          {!workflow && (
            <RadioGroup
              label={t('workflowKind')}
              options={workflowKinds(t)}
              value={kindOf(nodes)}
              disabled={pending}
              onValueChange={(next) => {
                setValues({ ...values, nodes: next === kindOf(true) })
              }}
            />
          )}
          {nodes ? (
            <Description>{t('workflowNodesDetail')}</Description>
          ) : (
            <>
              <StatusesEditor
                statuses={statuses}
                disabled={pending}
                newId={newId}
                error={
                  tried && problems.has('status')
                    ? t('statusNames', { most: longestName })
                    : undefined
                }
                onChange={(next) => {
                  setValues(withStatuses(values, next))
                }}
              />
              <Select
                label={t('statusInitial')}
                disabled={pending}
                options={statuses.map((status, index) => ({
                  value: status.id,
                  label: nameOf(status, index + 1),
                }))}
                value={initialId}
                onValueChange={(next) => {
                  setValues({ ...values, initialId: next })
                }}
              />
              <MovesEditor
                values={values}
                disabled={pending}
                error={tried ? movesError() : undefined}
                onChange={setValues}
              />
              <LimitsEditor
                definition={definition}
                values={values}
                tried={tried}
                disabled={pending}
                onChange={setValues}
              />
            </>
          )}
        </>
      )}
    </PartDialog>
  )
}
