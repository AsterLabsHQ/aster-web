import type { Message, useMessages } from '@aster/i18n/project-settings'
import type { IconName } from '@aster/ui/icons'
import type { Stage } from '../api'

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
