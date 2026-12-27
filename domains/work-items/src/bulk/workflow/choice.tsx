import { useMessages } from '@aster/i18n/bulk'
import {
  ActionList,
  Button,
  Description,
  FormGroup,
  Select,
  Textarea,
} from '@aster/ui'
import { useState } from 'react'
import type { RecordRow } from '../../record/api'
import { tipsOf, type Group, type Step } from './groups'
import { validReason, type planOf } from './input'

export function Items({ rows }: { rows: readonly RecordRow[] }) {
  const t = useMessages()
  const [count, show] = useState(5)
  const label = t('bulkFlowItems', { count: rows.length })
  return (
    <ActionList
      label={label}
      title={label}
      level={3}
      rows={rows.slice(0, count).map(({ id, title, statusName }) => ({
        id,
        name: title,
        meta: statusName,
      }))}
      footer={
        rows.length > count && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              show(count + 20)
            }}
          >
            {t('bulkFlowMore')}
          </Button>
        )
      }
    />
  )
}

function labelOf(step: Step, t: ReturnType<typeof useMessages>) {
  switch (step.kind) {
    case 'status':
      return step.label
    case 'confirm':
      return t('bulkNodeConfirm', { node: step.node.name })
    case 'return':
      return t('bulkNodeReturn', {
        node: step.node.name,
        target: step.target.name,
      })
  }
}

function reasonFor(
  { stays }: Group,
  node: boolean,
  t: ReturnType<typeof useMessages>,
) {
  return t(stays ?? (node ? 'bulkFlowNoNode' : 'bulkFlowNoStep'))
}

export function actionNames(
  plan: ReturnType<typeof planOf>,
  node: boolean,
  t: ReturnType<typeof useMessages>,
) {
  const names = new Map<string, string>()
  const mixed =
    new Set(plan.selected.map(({ group }) => group.typeName)).size > 1
  for (const { group, option } of plan.selected) {
    const action = option ? labelOf(option, t) : reasonFor(group, node, t)
    const label = [mixed && group.typeName, group.workflow, action]
      .filter(Boolean)
      .join(' · ')
    for (const row of group.rows) names.set(row.id, label)
  }
  return names
}

export function GroupChoice({
  group,
  label,
  option,
  reason,
  node,
  disabled,
  focus,
  error,
  onSelect,
  onReason,
}: {
  group: Group
  label: string
  option: Step | undefined
  reason: string | undefined
  node: boolean
  disabled: boolean
  focus: object | undefined
  error: boolean
  onSelect: (value: string) => void
  onReason: (value: string) => void
}) {
  const t = useMessages()
  const { rows, actions, conclusion } = group
  const steps = option ? actions.get(option.key) : undefined
  const waits = steps?.some((step) => step.kind !== 'status' && step.waits)
  const archives = steps?.some((step) => step.kind === 'status' && step.archive)
  const tips = tipsOf(steps ?? [])
  const options = [...actions.values()].map(([step]) => ({
    value: step.key,
    label: labelOf(step, t),
  }))
  return (
    <FormGroup label={label}>
      {options.length > 0 ? (
        <Select
          label={t(node ? 'bulkNodeChoice' : 'bulkStep')}
          options={options}
          placeholder={t('bulkFlowChoose')}
          disabled={disabled}
          focusRequest={error && reason !== undefined ? undefined : focus}
          error={error && !option ? t('bulkFlowMissingChoice') : undefined}
          value={option?.key ?? ''}
          onValueChange={onSelect}
        />
      ) : (
        <Description>
          {t('timelineLinkSummary', {
            value: t('bulkFlowStay'),
            summary: reasonFor(group, node, t),
          })}
        </Description>
      )}
      {reason !== undefined && (
        <Textarea
          label={t('bulkNodeReason')}
          disabled={disabled}
          value={reason}
          onValueChange={onReason}
          error={
            error && !validReason(reason)
              ? reason.trim() === ''
                ? t('bulkFlowMissingReason')
                : t('bulkFlowLongReason', { count: 1000 })
              : undefined
          }
          focusRequest={error ? focus : undefined}
        />
      )}
      {tips.map((tip) => (
        <Description key={tip}>{tip}</Description>
      ))}
      {archives === true && <Description>{t('bulkFlowArchive')}</Description>}
      {waits === true && <Description>{t('bulkFlowWait')}</Description>}
      {conclusion && <Description>{t('bulkFlowIndividual')}</Description>}
      <Items rows={rows} />
    </FormGroup>
  )
}
