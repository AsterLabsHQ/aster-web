import type { RecordType } from '../../record/api'
import type { Group } from './groups'
import { planOf, workflowInput } from './input'

export function finishTogether(
  groups: readonly Group[],
  type: RecordType,
  configRevision: number,
) {
  const plan = planOf(groups, new Map())
  const [first] = plan.steps
  if (first?.kind !== 'status') return
  // A manual change can cover just some groups. Only completed items may
  // stay behind when the command runs without asking.
  if (
    plan.selected.some(
      ({ group, option }) =>
        group.conclusion || (!option && group.stays !== 'bulkFlowDone'),
    )
  )
    return
  let forceReview = false
  for (const step of plan.steps) {
    if (
      step.kind !== 'status' ||
      step.form ||
      step.key !== first.key ||
      step.label !== first.label
    )
      return
    if (step.archive) forceReview = true
  }
  const input = workflowInput(plan, new Map(), new Map(), type, configRevision)
  if (input) return { plan, input, forceReview }
}
