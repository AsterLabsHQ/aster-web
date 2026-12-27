import { useMessages } from '@aster/i18n/project-settings'
import {
  Description,
  FormGroup,
  RadioGroup,
  Select,
  optionHue,
} from '@aster/ui'
import { useState } from 'react'
import type { Definition, Workflow } from '../api'
import { CurrentColors, FixedColors } from '../color-picker'
import { sameList, withColor } from '../colors'
import { editOf } from '../edit-of'
import { savedGroups as savedIds } from '../groups'
import { longestName } from '../limits'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { TypeChoice } from '../type-choice'
import { putWorkflow, typesWith } from './edit'
import { movesOf, problemsOf, valuesOf, withStatuses, workflowOf } from './form'
import {
  allStages,
  kindOf,
  stageText,
  statusNameAt,
  workflowKinds,
} from './kinds'
import { LimitsEditor } from './limits-editor'
import { mostMoves, unreachable } from './moves'
import { MovesEditor } from './moves-editor'
import { StatusesEditor } from './statuses'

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
  const [initial, setInitial] = useState(values.typeIds)
  const latest = (now: Definition) =>
    workflow ? typesWith(now, workflow.id).map(({ id }) => id) : []
  const bindings = (now: Definition) =>
    savedIds({ initial, ids: values.typeIds }, latest(now))
  const { statuses, initialId, nodes } = values
  const currentList = (current: Workflow | undefined) =>
    sameList(values.opened?.statuses, current?.statuses)
  function movesError() {
    if (problems.has('moves')) return t('movesMost', { most: mostMoves })
    if (!problems.has('unreachable')) return undefined
    const lost = unreachable(statuses, movesOf(values), initialId).at(0)
    return (
      lost &&
      t('movesMissing', {
        name: statusNameAt(t, lost, statuses.indexOf(lost) + 1),
      })
    )
  }
  const commit = () =>
    editOf(
      workflow,
      (now: Definition) => now.workflows,
      (now, before) =>
        !currentList(before)
          ? undefined
          : putWorkflow(
              now,
              workflowOf(values, before, newId, t('flowFirst')),
              bindings(now),
            ),
    )
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('workflowNew')}
      values={values}
      onChange={setValues}
      invalid={problems.size > 0}
      problem={currentList(workflow) ? undefined : t('colorListChanged')}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <TypeChoice
            types={definition.types}
            value={bindings(definition)}
            disabled={pending}
            onChange={(typeIds) => {
              setInitial(latest(definition))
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
          <CurrentColors
            opened={values.opened?.statuses}
            current={workflow?.statuses}
          />
          {nodes ? (
            <>
              <Description>{t('workflowNodesDetail')}</Description>
              <FormGroup label={t('statuses')}>
                <FixedColors
                  items={workflow ? statuses : values.fresh}
                  disabled={pending}
                  onChange={(id, color) => {
                    const changed = statuses.map((item) =>
                      item.id === id ? withColor(item, color) : item,
                    )
                    const fresh = values.fresh.map((item) =>
                      item.id === id ? withColor(item, color) : item,
                    )
                    setValues({ ...values, statuses: changed, fresh })
                  }}
                />
              </FormGroup>
            </>
          ) : (
            <>
              <StatusesEditor
                statuses={statuses}
                disabled={pending}
                newId={newId}
                error={
                  tried && problems.has('status')
                    ? statuses.length === 0
                      ? t('statusMissing')
                      : t('statusNames', { most: longestName })
                    : undefined
                }
                onChange={(next) => {
                  setValues(withStatuses(values, next))
                }}
              />
              <Select
                label={t('statusInitial')}
                placeholder={t('statusInitialMissing')}
                disabled={pending}
                options={statuses.map((status, index) => ({
                  value: status.id,
                  hue: optionHue(status.color),
                  label: statusNameAt(t, status, index + 1),
                }))}
                value={initialId}
                error={
                  tried && problems.has('initial')
                    ? t('statusInitialMissing')
                    : undefined
                }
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
