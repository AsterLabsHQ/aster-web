import { useMessages } from '@aster/i18n/automation-events'
import type { TriggerProps } from '../entry'
import { PartChoice } from '../part-choice'
import { nodesOf, typesOf, workflowsOf } from '../selectors'

export function WhenType({ control }: { readonly control: TriggerProps }) {
  const t = useMessages()
  const { context, value, disabled, onChange, showErrors } = control
  return (
    <PartChoice
      label={t('whenType')}
      parts={typesOf(context.definition)}
      value={value.typeId}
      disabled={disabled}
      showErrors={showErrors}
      prompt={t('whenChooseType')}
      onChange={(typeId) => {
        onChange({ ...value, typeId })
      }}
    />
  )
}

export function WhenNode({ control }: { readonly control: TriggerProps }) {
  const t = useMessages()
  const {
    context: { definition },
    value,
    disabled,
    onChange,
    showErrors,
  } = control
  const { nodeId, workflowId, ...base } = value
  return (
    <>
      <WhenType control={control} />
      <PartChoice
        optional
        label={t('autoWorkflow')}
        parts={workflowsOf(definition, value.typeId).filter(
          ({ nodeFlow }) => nodeFlow,
        )}
        value={workflowId}
        disabled={disabled || value.typeId === undefined}
        showErrors={showErrors}
        prompt={t('whenEveryWorkflow')}
        onChange={(id) => {
          onChange({
            ...base,
            ...(id && { workflowId: id }),
            ...(nodeId !== undefined && { nodeId }),
          })
        }}
      />
      <PartChoice
        optional
        label={t('whenNodeName')}
        parts={nodesOf(definition, value)}
        value={nodeId}
        disabled={disabled || value.typeId === undefined}
        showErrors={showErrors}
        prompt={t('whenEveryNode')}
        onChange={(id) => {
          onChange({
            ...base,
            ...(workflowId !== undefined && { workflowId }),
            ...(id && { nodeId: id }),
          })
        }}
      />
    </>
  )
}
