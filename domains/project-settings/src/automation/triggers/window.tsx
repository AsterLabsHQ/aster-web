import { useMessages, type Text } from '@aster/i18n/automation-events'
import { Description, Select } from '@aster/ui'
import { PartChoice } from '../part-choice'
import type { Context } from '../port'
import type { DateWindow } from '../schedule'
import { dateFields, nodesIn, nodeWorkflows } from '../schedule-options'
import { limits, PlanNumber } from './number'

function dateOptions(t: Text, nodes: boolean, fields: boolean) {
  return [
    { value: 'planned_start_date', label: t('planStart') },
    { value: 'planned_due_date', label: t('planDue') },
    { value: 'date_field', label: t('planField'), disabled: !fields },
    {
      value: 'node_planned_start_date',
      label: t('planNodeStart'),
      disabled: !nodes,
    },
    {
      value: 'node_planned_due_date',
      label: t('planNodeDue'),
      disabled: !nodes,
    },
    {
      value: 'node_completed_date',
      label: t('planNodeCompleted'),
      disabled: !nodes,
    },
  ] as const
}

function nodeDate(source: DateWindow['source']) {
  return (
    source === 'node_completed_date' ||
    source === 'node_planned_start_date' ||
    source === 'node_planned_due_date'
  )
}

function changeDate(
  value: DateWindow,
  source: DateWindow['source'],
): DateWindow {
  if (nodeDate(value.source) && nodeDate(source)) return { ...value, source }
  return {
    kind: value.kind,
    source,
    fromDays: value.fromDays,
    toDays: value.toDays,
  }
}

export function WindowFilter({
  context,
  value,
  disabled,
  showErrors,
  onChange,
}: {
  readonly context: Context
  readonly value: DateWindow
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly onChange: (next: DateWindow) => void
}) {
  const t = useMessages()
  const workflows = nodeWorkflows(context)
  const fields = dateFields(context)
  const { typeId } = context.trigger
  const hasType = typeId !== undefined && typeId !== ''
  const options = dateOptions(
    t,
    !hasType || workflows.length > 0,
    !hasType || fields.length > 0,
  )
  return (
    <>
      <Select
        label={t('planSource')}
        value={value.source}
        options={options}
        disabled={disabled}
        onValueChange={(source) => {
          const next = options.find((entry) => entry.value === source)
          if (next && next.value !== value.source)
            onChange(changeDate(value, next.value))
        }}
      />
      {value.source === 'date_field' && (
        <PartChoice
          label={t('planField')}
          parts={fields}
          value={value.fieldId}
          prompt={t('notifyFieldChoose')}
          disabled={disabled || !hasType}
          showErrors={showErrors}
          onChange={(fieldId) => {
            onChange({ ...value, fieldId })
          }}
        />
      )}
      {nodeDate(value.source) && (
        <>
          <PartChoice
            label={t('autoWorkflow')}
            value={value.workflowId}
            parts={workflows}
            prompt={t('moveWorkflow')}
            disabled={disabled || !hasType}
            showErrors={showErrors}
            onChange={(workflowId) => {
              onChange({ ...value, workflowId })
            }}
          />
          <PartChoice
            label={t('whenNodeName')}
            value={value.nodeId}
            parts={nodesIn(context, value.workflowId)}
            prompt={t('planChooseNode')}
            disabled={
              disabled ||
              value.workflowId === undefined ||
              value.workflowId === ''
            }
            showErrors={showErrors}
            onChange={(nodeId) => {
              onChange({ ...value, nodeId })
            }}
          />
        </>
      )}
      <Description>{t('planWindowHint')}</Description>
      <PlanNumber
        label={t('planWindowFrom')}
        limit={limits.offset}
        value={value.fromDays}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(fromDays) => {
          onChange({ ...value, fromDays })
        }}
      />
      <PlanNumber
        label={t('planWindowTo')}
        limit={limits.offset}
        value={value.toDays}
        disabled={disabled}
        showErrors={showErrors}
        reversed={value.toDays < value.fromDays}
        onChange={(toDays) => {
          onChange({ ...value, toDays })
        }}
      />
    </>
  )
}
