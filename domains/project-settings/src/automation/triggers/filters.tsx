import { useMessages, type Text } from '@aster/i18n/automation-events'
import { Select } from '@aster/ui'
import { stageOf, useStageChoices } from '../../workflows/kinds'
import { PartChoice } from '../part-choice'
import type { Context } from '../port'
import type { CollectionFilter } from '../schedule'
import { filterStatuses, nodesIn, nodeWorkflows } from '../schedule-options'
import { workflowsOf } from '../selectors'
import { Selection } from './selection'
import { WindowFilter } from './window'

type Kind = CollectionFilter['kind']
export function newFilter(kind: Kind): CollectionFilter {
  switch (kind) {
    case 'status':
      return { kind, operator: 'in', statusIds: [] }
    case 'status_category':
      return { kind, operator: 'in', categories: [] }
    case 'active_node':
    case 'workflow_node':
      return { kind, workflowId: '', nodeIds: [] }
    case 'date_window':
      return { kind, source: 'planned_due_date', fromDays: 0, toDays: 0 }
  }
}

function kinds(t: Text, nodes: boolean) {
  return [
    { value: 'status_category', label: t('planCategory') },
    { value: 'status', label: t('compareStatus') },
    { value: 'active_node', label: t('planActiveNode'), disabled: !nodes },
    { value: 'workflow_node', label: t('planAnyNode'), disabled: !nodes },
    { value: 'date_window', label: t('planWindow') },
  ] as const
}

function operators(t: Text) {
  return [
    { value: 'in', label: t('compareAny') },
    { value: 'not_in', label: t('compareNone') },
  ] as const
}

type Props = {
  readonly context: Context
  readonly value: CollectionFilter
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly onChange: (value: CollectionFilter) => void
}

function Choices({ context, value, disabled, showErrors, onChange }: Props) {
  const t = useMessages()
  const stages = useStageChoices()
  const { typeId } = context.trigger
  if (value.kind === 'date_window')
    return (
      <WindowFilter
        context={context}
        value={value}
        disabled={disabled}
        showErrors={showErrors}
        onChange={onChange}
      />
    )
  if (value.kind === 'status_category')
    return (
      <Selection
        label={t('planCategory')}
        parts={stages}
        ids={value.categories}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(ids) => {
          const categories = ids.flatMap((id) => stageOf(id) ?? [])
          onChange({ ...value, categories })
        }}
      />
    )
  const flows =
    value.kind === 'status'
      ? workflowsOf(context.definition, typeId)
      : nodeWorkflows(context)
  const requiresWorkflow = value.kind !== 'status' || flows.length > 0
  const hasType = typeId !== undefined && typeId !== ''
  const hasWorkflow = value.workflowId !== undefined && value.workflowId !== ''
  return (
    <>
      {(requiresWorkflow || value.workflowId !== undefined) && (
        <PartChoice
          label={t('autoWorkflow')}
          value={value.workflowId}
          parts={flows}
          prompt={t('moveWorkflow')}
          optional={!requiresWorkflow}
          disabled={disabled || !hasType}
          showErrors={showErrors}
          onChange={(workflowId) => {
            if (value.kind === 'status' && !workflowId) {
              const { workflowId: _old, ...base } = value
              onChange(base)
            } else onChange({ ...value, workflowId })
          }}
        />
      )}
      {value.kind === 'status' ? (
        <Selection
          label={t('compareStatus')}
          parts={filterStatuses(context, value.workflowId)}
          ids={value.statusIds}
          disabled={disabled || !hasType || (requiresWorkflow && !hasWorkflow)}
          showErrors={showErrors}
          onChange={(statusIds) => {
            onChange({ ...value, statusIds })
          }}
        />
      ) : (
        <Selection
          label={t('planNodes')}
          parts={nodesIn(context, value.workflowId)}
          ids={value.nodeIds}
          disabled={disabled || !hasWorkflow}
          showErrors={showErrors}
          onChange={(nodeIds) => {
            onChange({ ...value, nodeIds })
          }}
        />
      )}
    </>
  )
}

export function Filter({
  context,
  value,
  disabled,
  showErrors,
  onChange,
  focusRequest,
}: Props & { readonly focusRequest: object | undefined }) {
  const t = useMessages()
  const { typeId } = context.trigger
  const options = kinds(
    t,
    typeId === undefined || typeId === '' || nodeWorkflows(context).length > 0,
  )
  const comparisons = operators(t)
  return (
    <>
      <Select
        label={t('planFilterBy')}
        value={value.kind}
        options={options}
        disabled={disabled}
        focusRequest={focusRequest}
        onValueChange={(choice) => {
          const next = options.find((option) => option.value === choice)
          if (!next || next.value === value.kind) return
          if (
            'nodeIds' in value &&
            (next.value === 'active_node' || next.value === 'workflow_node')
          )
            onChange({ ...value, kind: next.value })
          else onChange(newFilter(next.value))
        }}
      />
      {'operator' in value && (
        <Select
          label={t('compareOperator')}
          value={value.operator}
          options={comparisons}
          disabled={disabled}
          onValueChange={(choice) => {
            const next = comparisons.find((option) => option.value === choice)
            if (next) onChange({ ...value, operator: next.value })
          }}
        />
      )}
      <Choices
        context={context}
        value={value}
        disabled={disabled}
        showErrors={showErrors}
        onChange={onChange}
      />
    </>
  )
}
