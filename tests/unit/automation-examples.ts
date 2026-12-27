import type {
  AutomationDefinition,
  Context,
  Rule,
  Step,
  Trigger,
} from '../../domains/project-settings/src/automation/port'

export const statusFlow = {
  id: 'track',
  key: 'track',
  name: 'Tracking',
  initialStatusId: 'open',
  statuses: [
    { id: 'open', name: 'Open', category: 'todo' },
    { id: 'done', name: 'Done', category: 'done' },
  ],
  transitions: [{ from: 'open', to: 'done' }],
} as const

export const definition: AutomationDefinition = {
  fields: [
    { id: 'owner', key: 'owner', name: 'Owner', kind: 'text' },
    { id: 'score', key: 'score', name: 'Score', kind: 'number' },
  ],
  types: [
    {
      id: 'bug',
      key: 'bug',
      name: 'Bug',
      fieldBindings: [{ fieldId: 'owner' }, { fieldId: 'score' }],
      workflowIds: ['track', 'review'],
      roleIds: ['lead'],
    },
  ],
  roles: [{ id: 'lead', key: 'lead', name: 'Lead' }],
  workflows: [
    statusFlow,
    {
      ...statusFlow,
      id: 'review',
      key: 'review',
      name: 'Review',
      nodeFlow: {
        startNodeId: 'check',
        inProgressStatusId: 'open',
        completedStatusId: 'done',
        nodes: [{ id: 'check', name: 'Check' }],
        edges: [],
      },
    },
  ],
  forms: [],
  relations: [],
}
export const created: Trigger = {
  eventType: 'work_item.created',
  typeId: 'bug',
}
const executor = { id: 'runner', name: 'Runner', automationAssign: true }
export const context: Context = {
  definition,
  trigger: created,
  executor,
  members: [{ id: 'writer', name: 'Writer', kind: 'human', disabled: false }],
}
export const options = {
  definition,
  executors: [executor],
  members: context.members,
}
export const fields: Step = { kind: 'set_fields', values: { owner: 'Support' } }
export const dates: Step = {
  kind: 'set_dates',
  startDate: '',
  dueDate: 'today+3',
}
export const notice: Step = {
  kind: 'send_notification',
  recipients: [
    { kind: 'members', memberIds: ['writer'] },
    { kind: 'roles', roleIds: ['lead'] },
  ],
  notificationTemplate: {
    title: 'New issue',
    paragraphs: ['Take a look'],
    fields: [{ fieldId: 'score', label: 'Points' }],
  },
}
export const rule: Rule = {
  id: 'example',
  revision: 8,
  name: 'Triage',
  installationId: executor.id,
  enabled: false,
  trigger: created,
  conditionMatch: 'any',
  conditions: [],
  actions: [fields, dates],
}
