import { useMessages } from '@aster/i18n/project-settings'
import { Description, FormDialog, Input, SearchSelect, Select } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Refusal, Workflow } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { longestName, nameProblem } from '../limits'
import type { PartDialogProps } from '../part-list'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'
import { kindOfType, lookOfKind } from '../types/kinds'
import { putWorkflow } from './edit'
import {
  movesOf,
  problemsOf,
  valuesOf,
  withStatuses,
  workflowOf,
  type WorkflowProblem,
  type WorkflowValues,
} from './form'
import { allStages, stageText } from './kinds'
import { mostMoves, unreachable } from './moves'
import { MovesEditor } from './moves-editor'
import { StatusesEditor, useStatusName } from './statuses'

const noProblems: ReadonlySet<WorkflowProblem> = new Set()

// Makes a new workflow, or changes the one that it gets.
export function WorkflowDialog({
  dialog: { item: workflow, open, returnFocus, onClose, onClosed },
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<Workflow>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const labels = useSelectLabels()
  const nameOf = useStatusName()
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
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  // The nodes of this one are the business of another page.
  const nodes = workflow?.nodeFlow !== undefined
  const found = problemsOf(values)
  const blocked = nodes ? found.has('name') : found.size > 0
  const problems = tried ? found : noProblems
  const { statuses, initialId } = values
  const typeChoices = definition.types.map((type) =>
    choiceOf(type.id, type.name, lookOfKind(kindOfType(type)).icon),
  )
  function put(next: WorkflowValues) {
    setValues(next)
    setRefusal(undefined)
  }
  async function send() {
    setPending(true)
    setRefusal(undefined)
    const next = workflowOf(values, workflow, newId)
    const result = await save((now) =>
      putWorkflow(now, next, new Set(values.typeIds)),
    )
    setPending(false)
    if (typeof result === 'string') setRefusal(result)
    else onClose()
  }
  function movesError() {
    if (problems.has('moves')) return t('movesMost', { most: mostMoves })
    if (!problems.has('unreachable')) return undefined
    const lost = unreachable(statuses, movesOf(values), initialId).at(0)
    return (
      lost &&
      t('movesMissing', { name: nameOf(lost, statuses.indexOf(lost) + 1) })
    )
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={
        workflow ? t('fieldEdit', { name: workflow.name }) : t('workflowNew')
      }
      description={t('fieldDraftHint')}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={refusal && refusalText(t, refusal)}
      onSubmit={() => {
        setTried(true)
        if (found.has('name')) setFocus({})
        if (!blocked) void send()
      }}
    >
      <Input
        label={t('fieldName')}
        value={values.name}
        onChange={(name) => {
          put({ ...values, name })
        }}
        error={
          problems.has('name')
            ? nameProblem(values.name) === 'missing'
              ? t('fieldNameMissing')
              : t('textMost', { most: longestName })
            : undefined
        }
        focusRequest={focus}
      />
      <SearchSelect
        multiple
        allowClear
        label={t('fieldTypes')}
        placeholder={t('fieldTypesNone')}
        items={typeChoices}
        value={typeChoices.filter(({ id }) => values.typeIds.includes(id))}
        disabled={pending}
        labels={labels}
        onValueChange={(choices) => {
          put({ ...values, typeIds: choices.map(({ id }) => id) })
        }}
      />
      {nodes ? (
        <Description>{t('workflowNodesDetail')}</Description>
      ) : (
        <>
          <StatusesEditor
            statuses={statuses}
            disabled={pending}
            newId={newId}
            error={
              problems.has('status')
                ? t('statusNames', { most: longestName })
                : undefined
            }
            onChange={(next) => {
              put(withStatuses(values, next))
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
              put({ ...values, initialId: next })
            }}
          />
          <MovesEditor
            values={values}
            disabled={pending}
            error={movesError()}
            onChange={put}
          />
        </>
      )}
    </FormDialog>
  )
}
