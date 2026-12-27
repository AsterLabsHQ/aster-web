import type { Message } from '@aster/i18n/automation'
import { onlyKeys } from './entry'
import type { Context, RuleInput, Step, Trigger } from './port'

export function isRecurring(trigger: Trigger) {
  return trigger.eventType === 'automation.recurring_scheduled'
}

export function collectionIssue(
  trigger: Trigger,
  count: number,
): Message | undefined {
  if (trigger.eventType !== 'automation.collection_scheduled') return undefined
  const total = count + (trigger.collection?.filters?.length ?? 0)
  return total < 1 || total > 20 ? 'autoCollectionCount' : undefined
}

// A digest is a fixed step. Its destination and ordered charts travel with
// the saved rule, but cannot be created, removed or rearranged here.
function chartKnown(chart: object) {
  if (!('kind' in chart) || !('chartId' in chart)) return false
  switch (chart.kind) {
    case 'metric_board':
      return (
        'boardId' in chart && onlyKeys(chart, ['kind', 'chartId', 'boardId'])
      )
    case 'panorama_view':
      return 'viewId' in chart && onlyKeys(chart, ['kind', 'chartId', 'viewId'])
    case 'project_view':
      return (
        'projectId' in chart &&
        'viewId' in chart &&
        onlyKeys(chart, ['kind', 'chartId', 'viewId', 'projectId'])
      )
    default:
      return false
  }
}

export function validPlan({
  trigger,
  conditions,
  conditionMatch,
  actions,
}: Pick<RuleInput, 'trigger' | 'conditions' | 'conditionMatch' | 'actions'>) {
  if (!isRecurring(trigger))
    return (
      !actions.some(({ kind }) => kind === 'send_metric_digest') &&
      !collectionIssue(trigger, conditions.length)
    )
  const step = actions.at(0)
  return (
    actions.length === 1 &&
    conditionMatch === 'all' &&
    !conditions.length &&
    step?.kind === 'send_metric_digest' &&
    onlyKeys(step, ['kind', 'channelId', 'memberIds', 'charts']) &&
    (step.channelId !== undefined) !== (step.memberIds !== undefined) &&
    step.charts !== undefined &&
    step.charts.length > 0 &&
    step.charts.length <= 10 &&
    step.charts.every(chartKnown)
  )
}

export function afterSteps(context: Context, steps: readonly Step[]): Context {
  const previousMove = steps.findLast(
    ({ kind }) => kind === 'transition_status',
  )
  const earlierValues = new Map(
    steps.flatMap(({ kind, values }) =>
      kind === 'set_fields' ? Object.entries(values ?? {}) : [],
    ),
  )
  return { ...context, earlierValues, ...(previousMove && { previousMove }) }
}
