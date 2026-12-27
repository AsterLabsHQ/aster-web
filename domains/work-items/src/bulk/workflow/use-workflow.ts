import { useMessages } from '@aster/i18n/bulk'
import { useState } from 'react'
import { useFieldForm } from '../../use-field-form'
import { actionNames } from './choice'
import { planOf, validReason, workflowInput } from './input'
import type { WorkflowProps } from './props'
import type { useWorkflowGroups } from './read'

type Answers = ReadonlyMap<string, string>
type Decision = ReturnType<typeof planOf>['selected'][number]

export function useWorkflow(
  props: WorkflowProps,
  answer: ReturnType<typeof useWorkflowGroups>,
) {
  const t = useMessages()
  const { type, configRevision, onReview } = props
  const [choices, choose] = useState<Answers>(new Map())
  const [reasons, write] = useState<Answers>(new Map())
  const [focus, request] = useState<{ key: string }>()
  const [start] = useState({})
  const [invalid, setInvalid] = useState(false)
  const data = answer.state === 'ready' ? answer.value : undefined
  const plan = planOf(data?.groups ?? [], choices)
  const fields = plan.forms.flatMap((form) => form.fields)
  const entry = useFieldForm(undefined, () => fields)
  const first = plan.selected.find(({ group }) => group.actions.size > 0)
  function wrong({ group, option, reasonKey }: Decision) {
    return (
      (group.actions.size > 0 && !option) ||
      (reasonKey !== undefined && !validReason(reasons.get(reasonKey) ?? ''))
    )
  }
  function submit() {
    const missing = plan.selected.find(wrong)
    request(missing && { key: missing.group.key })
    const filled = entry.accept(!missing)
    if (!filled || missing) return
    const input = workflowInput(
      plan,
      reasons,
      entry.changed(),
      type,
      configRevision,
    )
    setInvalid(!input)
    if (input) onReview(input, actionNames(plan, props.mode === 'node', t))
  }
  return {
    answer,
    entry,
    plan,
    submit,
    invalid,
    stale: data?.stale ?? [],
    moved: data?.changed === true,
    first,
    choice: (decision: Decision) => {
      const { group, reasonKey } = decision
      return {
        error: focus !== undefined && wrong(decision),
        focus: focus
          ? focus.key === group.key
            ? focus
            : undefined
          : first === decision
            ? start
            : undefined,
        reason:
          reasonKey === undefined ? undefined : (reasons.get(reasonKey) ?? ''),
        select: (value: string) => {
          request(undefined)
          setInvalid(false)
          choose(new Map(choices).set(group.key, value))
          entry.restart()
        },
        explain: (value: string) => {
          if (reasonKey !== undefined)
            write(new Map(reasons).set(reasonKey, value))
        },
      }
    },
  }
}
