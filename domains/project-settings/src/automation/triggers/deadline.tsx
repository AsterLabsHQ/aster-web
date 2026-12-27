import { useMessages, type Text } from '@aster/i18n/automation-events'
import { Checkbox, Description, FormGroup, Select } from '@aster/ui'
import { Conditions } from '../conditions'
import type { TriggerProps } from '../entry'
import { PartChoice } from '../part-choice'
import type { Trigger } from '../port'
import type { Deadline } from '../schedule'
import { dateFields, nodeWorkflows } from '../schedule-options'
import { PlanClock } from './clock'
import { limits, PlanNumber } from './number'
import { WhenType } from './parts'
import { PlanNodes } from './selection'

function sourceOptions(t: Text, nodes: boolean, fields: boolean) {
  return [
    { value: 'planned_due_date', label: t('planDue') },
    { value: 'date_field', label: t('planField'), disabled: !fields },
    {
      value: 'node_planned_start',
      label: t('planNodeStart'),
      disabled: !nodes,
    },
    { value: 'node_planned_due', label: t('planNodeDue'), disabled: !nodes },
  ] as const
}

function changeSource(
  value: Trigger,
  deadline: Deadline,
  source: Deadline['source'],
): Trigger {
  const { eventType, typeId } = value
  const hasType = typeId !== undefined && typeId !== ''
  const nodes =
    (source === 'node_planned_start' || source === 'node_planned_due') &&
    (deadline.source === 'node_planned_start' ||
      deadline.source === 'node_planned_due')
  return {
    ...(nodes ? value : { eventType, ...(hasType && { typeId }) }),
    deadline: { ...deadline, source },
  }
}

function Recurrence({
  control,
  deadline,
}: {
  readonly control: TriggerProps
  readonly deadline: Deadline
}) {
  const t = useMessages()
  const { value, context, onChange, disabled, showErrors } = control
  const { recurrence, ...once } = deadline
  return (
    <>
      <Checkbox
        label={t('planRepeat')}
        checked={!!recurrence}
        disabled={disabled}
        onCheckedChange={(checked) => {
          onChange({
            ...value,
            deadline: checked
              ? { ...once, recurrence: { everyDays: 1 } }
              : once,
          })
        }}
      />
      {recurrence && (
        <>
          <PlanNumber
            label={t('planRepeatDays')}
            limit={limits.repeat}
            value={recurrence.everyDays}
            disabled={disabled}
            showErrors={showErrors}
            onChange={(everyDays) => {
              onChange({
                ...value,
                deadline: { ...once, recurrence: { ...recurrence, everyDays } },
              })
            }}
          />
          <FormGroup label={t('planStop')}>
            <Description>{t('planStopHint')}</Description>
            <Conditions
              scalarOnly
              context={context}
              disabled={disabled}
              showErrors={showErrors}
              conditions={recurrence.stopWhen ?? []}
              onChange={(stopWhen) => {
                const next = {
                  everyDays: recurrence.everyDays,
                  ...(stopWhen.length > 0 && { stopWhen }),
                }
                onChange({ ...value, deadline: { ...once, recurrence: next } })
              }}
            />
          </FormGroup>
        </>
      )}
    </>
  )
}

export function DateReached(control: TriggerProps) {
  const t = useMessages()
  const { value, context, onChange, disabled, showErrors } = control
  const { deadline, typeId } = value
  if (!deadline) return null
  const hasType = typeId !== undefined && typeId !== ''
  const fields = dateFields(context)
  const options = sourceOptions(
    t,
    !hasType || nodeWorkflows(context).length > 0,
    !hasType || fields.length > 0,
  )
  return (
    <>
      <WhenType control={control} />
      <Select
        label={t('planSource')}
        value={deadline.source}
        options={options}
        disabled={disabled}
        onValueChange={(choice) => {
          const next = options.find((option) => option.value === choice)
          if (next && next.value !== deadline.source)
            onChange(changeSource(value, deadline, next.value))
        }}
      />
      {deadline.source === 'date_field' && (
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
      {(deadline.source === 'node_planned_start' ||
        deadline.source === 'node_planned_due') && (
        <PlanNodes control={control} />
      )}
      <PlanNumber
        label={t('planOffset')}
        limit={limits.offset}
        value={deadline.offsetDays ?? 0}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(offsetDays) => {
          onChange({ ...value, deadline: { ...deadline, offsetDays } })
        }}
      />
      <Description>{t('planOffsetHint')}</Description>
      <PlanClock
        value={deadline}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(clock) => {
          onChange({ ...value, deadline: { ...deadline, ...clock } })
        }}
      />
      <Recurrence control={control} deadline={deadline} />
    </>
  )
}
