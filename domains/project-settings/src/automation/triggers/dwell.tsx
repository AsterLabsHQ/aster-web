import { useMessages, type Text } from '@aster/i18n/automation-events'
import { Description, Select } from '@aster/ui'
import type { TriggerProps } from '../entry'
import { PartChoice } from '../part-choice'
import {
  dwellStatuses,
  nodeWorkflows,
  statusWorkflows,
} from '../schedule-options'
import { limits, PlanNumber } from './number'
import { WhenType } from './parts'
import { PlanNodes } from './selection'

function sourceOptions(t: Text, nodes: boolean, statuses: boolean) {
  return [
    { value: 'status', label: t('compareStatus'), disabled: !statuses },
    { value: 'node', label: t('whenNodeName'), disabled: !nodes },
  ] as const
}

function StatusTarget({ control }: { readonly control: TriggerProps }) {
  const t = useMessages()
  const { context, value, disabled, showErrors, onChange } = control
  const { workflowId, ...base } = value
  const workflows = statusWorkflows(context)
  return (
    <>
      {(workflows.length > 0 || workflowId !== undefined) && (
        <PartChoice
          optional
          label={t('autoWorkflow')}
          prompt={t('whenEveryWorkflow')}
          value={workflowId}
          parts={workflows}
          disabled={disabled || !value.typeId}
          showErrors={showErrors}
          onChange={(id) => onChange(id ? { ...base, workflowId: id } : base)}
        />
      )}
      <PartChoice
        label={t('compareStatus')}
        prompt={t('planChooseStatus')}
        value={value.statusId}
        parts={dwellStatuses(context.definition, value)}
        disabled={disabled || !value.typeId}
        showErrors={showErrors}
        onChange={(statusId) => onChange({ ...value, statusId })}
      />
      <Description>{t('planNonterminal')}</Description>
    </>
  )
}

export function DwellElapsed(control: TriggerProps) {
  const t = useMessages()
  const { value, context, onChange, disabled, showErrors } = control
  const { eventType, typeId, dwell } = value
  if (!dwell) return null
  const nodes = nodeWorkflows(context)
  const statuses = dwellStatuses(context.definition, {
    eventType,
    ...(typeId && { typeId }),
  })
  const options = sourceOptions(
    t,
    !typeId || !!nodes.length,
    !typeId || !!statuses.length,
  )
  return (
    <>
      <WhenType control={control} />
      <Select
        label={t('planDwellSource')}
        value={dwell.source}
        options={options}
        disabled={disabled}
        onValueChange={(choice) => {
          const next = options.find((item) => item.value === choice)
          if (next && next.value !== dwell.source)
            onChange({
              eventType,
              ...(typeId && { typeId }),
              dwell: { ...dwell, source: next.value },
            })
        }}
      />
      {dwell.source === 'node' ? (
        <PlanNodes control={control} />
      ) : (
        <StatusTarget control={control} />
      )}
      <PlanNumber
        label={t('planMinutes')}
        limit={limits.duration}
        value={dwell.durationMinutes}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(durationMinutes) =>
          onChange({ ...value, dwell: { ...dwell, durationMinutes } })
        }
      />
    </>
  )
}
