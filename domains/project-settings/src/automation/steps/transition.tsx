import { useMessages } from '@aster/i18n/automation'
import { Description } from '@aster/ui'
import type { StepProps } from '../entry'
import { PartChoice } from '../part-choice'
import { statusesOf, workflowsOf } from '../selectors'
import { moveWorkflows, possibleMoves } from '../transitions'

export function Transition({
  value,
  context,
  disabled,
  showErrors,
  onChange,
}: StepProps) {
  const t = useMessages()
  const {
    definition,
    trigger: { typeId },
  } = context
  const { kind, workflowId, fromStatusId, toStatusId } = value
  const workflows = workflowsOf(definition, typeId)
  const moves = possibleMoves(context, workflowId)
  const statuses =
    workflows.find(({ id }) => id === workflowId)?.statuses ??
    statusesOf(definition, typeId)
  const from = statuses.filter(({ id }) =>
    moves.some((move) => move.from === id),
  )
  const to = statuses.filter(({ id }) =>
    moves.some((move) => move.from === fromStatusId && move.to === id),
  )
  const named = workflows.length > 0
  return (
    <>
      {(named || workflowId !== undefined) && (
        <PartChoice
          label={t('autoWorkflow')}
          parts={moveWorkflows(context)}
          value={workflowId}
          optional={!named}
          disabled={disabled}
          showErrors={showErrors}
          prompt={t(named ? 'moveWorkflow' : 'moveDefault')}
          onChange={(id) => {
            onChange({ kind, ...(id && { workflowId: id }) })
          }}
        />
      )}
      <PartChoice
        label={t('moveFrom')}
        parts={from}
        value={fromStatusId}
        disabled={disabled || !moves.length}
        showErrors={showErrors}
        prompt={t('moveSource')}
        onChange={(id) => {
          onChange({
            kind,
            ...(workflowId !== undefined && { workflowId }),
            fromStatusId: id,
          })
        }}
      />
      <PartChoice
        label={t('moveTo')}
        parts={to}
        value={toStatusId}
        disabled={disabled || !to.length}
        showErrors={showErrors}
        prompt={t('moveDest')}
        onChange={(id) => {
          onChange({ ...value, toStatusId: id })
        }}
      />
      <Description>{t('moveHint')}</Description>
    </>
  )
}
