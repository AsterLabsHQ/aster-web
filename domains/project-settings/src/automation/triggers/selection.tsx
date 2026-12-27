import { useMessages } from '@aster/i18n/automation-events'
import { SearchSelect } from '@aster/ui'
import { useSelectLabels } from '../../choices'
import type { TriggerProps } from '../entry'
import { PartChoice, partChoices } from '../part-choice'
import { nodesIn, nodeWorkflows, selectedNodes } from '../schedule-options'

export function Selection({
  parts,
  ids,
  disabled,
  showErrors,
  label,
  optional = false,
  onChange,
}: {
  readonly parts: readonly { readonly id: string; readonly name: string }[]
  readonly ids: readonly string[]
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly label: string
  readonly optional?: boolean
  readonly onChange: (ids: readonly string[]) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { items, selected } = partChoices(parts, ids, t('partUnavailable'))
  const missing = ids.some((id) => !parts.some((item) => item.id === id))
  return (
    <SearchSelect
      multiple
      allowClear
      label={label}
      placeholder={optional ? t('whenEveryNode') : t('valueChoose')}
      labels={labels}
      items={items}
      value={selected}
      disabled={disabled}
      error={
        missing
          ? t('planReplace')
          : ids.length > 50
            ? t('compareMost', { count: 50 })
            : showErrors && !optional && !ids.length
              ? t('valueMissing')
              : undefined
      }
      onValueChange={(choices) => {
        onChange(choices.map(({ id }) => id))
      }}
    />
  )
}

export function PlanNodes({ control }: { readonly control: TriggerProps }) {
  const t = useMessages()
  const { value, context, disabled, showErrors, onChange } = control
  const { nodeId: _one, nodeIds: _many, ...base } = value
  const ids = selectedNodes(value)
  return (
    <>
      <PartChoice
        label={t('autoWorkflow')}
        prompt={t('moveWorkflow')}
        value={value.workflowId}
        parts={nodeWorkflows(context)}
        disabled={disabled || value.typeId === undefined || value.typeId === ''}
        showErrors={showErrors}
        onChange={(workflowId) => {
          onChange({ ...value, workflowId })
        }}
      />
      <Selection
        optional
        label={t('planNodes')}
        ids={ids}
        parts={nodesIn(context, value.workflowId)}
        disabled={
          disabled || value.workflowId === undefined || value.workflowId === ''
        }
        showErrors={showErrors}
        onChange={(next) => {
          const [first] = next
          if (first === undefined) onChange(base)
          else if (next.length === 1) onChange({ ...base, nodeId: first })
          else onChange({ ...base, nodeIds: next })
        }}
      />
    </>
  )
}
