import { useMessages, type Message } from '@aster/i18n/project-settings'
import type { IconName } from '@aster/ui/icons'
import type { Stage, Status } from '../api'

export const workflowIcon: IconName = 'ListTodo'

export const kindOf = (nodes: boolean) => (nodes ? 'nodes' : 'statuses')
export const workflowKinds = (t: ReturnType<typeof useMessages>) =>
  [false, true].map((nodes) => ({
    value: kindOf(nodes),
    label: t(nodes ? 'workflowByNodes' : 'workflowByStatus'),
    description: t(nodes ? 'workflowByNodesDetail' : 'workflowByStatusDetail'),
  }))

// Everything these pages know about how far a status is.
const stages: Readonly<Record<Stage, Message>> = {
  todo: 'stageTodo',
  in_progress: 'stageActive',
  done: 'stageDone',
}
export const allStages = [
  'todo',
  'in_progress',
  'done',
] as const satisfies readonly Stage[]
export const stageText = (stage: Stage) => stages[stage]
export const stageOf = (value: string) =>
  allStages.find((stage) => stage === value)

export function useStageChoices() {
  const t = useMessages()
  return allStages.map((id) => ({ id, name: t(stageText(id)) }))
}

export const statusNameAt = (
  t: ReturnType<typeof useMessages>,
  { name }: Status,
  number: number,
) => name.trim() || t('statusNumber', { number })

export function statusNameIn(
  t: ReturnType<typeof useMessages>,
  statuses: readonly Status[],
  id: string,
) {
  const index = statuses.findIndex((status) => status.id === id)
  const status = statuses.at(index)
  return status ? statusNameAt(t, status, index + 1) : id
}
