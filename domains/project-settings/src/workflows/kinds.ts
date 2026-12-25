import type { Message } from '@aster/i18n/project-settings'
import type { IconName } from '@aster/ui/icons'
import type { Stage } from '../api'

export const workflowIcon: IconName = 'ListTodo'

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
