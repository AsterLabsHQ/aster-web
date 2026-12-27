import type { CancellationSignal } from '@aster/platform'
import type { Definition, Workflow } from '../api'

export type AutomationDefinition = Definition & {
  readonly defaults?: readonly {
    readonly id: string
    readonly workflow?: Pick<Workflow, 'statuses' | 'transitions'>
  }[]
}

export type Executor = {
  readonly id: string
  readonly name: string
  readonly automationAssign?: boolean
}

export type Member = {
  readonly id: string
  readonly name: string
  readonly kind: 'human' | 'agent'
  readonly disabled: boolean
}

export type Trigger = {
  readonly eventType:
    | 'work_item.created'
    | 'work_item.updated'
    | 'work_item.status_changed'
    | 'work_item.assignees_changed'
    | 'work_item.node_activated'
    | 'work_item.node_completed'
    | 'work_item.date_reached'
    | 'work_item.dwell_elapsed'
    | 'automation.collection_scheduled'
    | 'automation.recurring_scheduled'
  readonly typeId?: string
  readonly fieldId?: string
  readonly statusId?: string
  readonly nodeId?: string
  readonly nodeIds?: readonly string[]
  readonly workflowId?: string
  readonly includeImported?: boolean
  // Only the server and transport interpret these. Resuming keeps them intact.
  readonly deadline?: object
  readonly dwell?: object
  readonly collection?: object
  readonly schedule?: object
}

export type Context = {
  readonly definition: AutomationDefinition
  readonly members: readonly Member[]
  readonly trigger: Trigger
  readonly executor: Executor | undefined
}

export type Condition = {
  readonly property?: 'status' | 'assignee' | 'type' | 'due_date'
  readonly fieldId?: string
  readonly operator?:
    | 'eq'
    | 'ne'
    | 'gt'
    | 'lt'
    | 'contains'
    | 'any_of'
    | 'none_of'
    | 'is_empty'
    | 'is_set'
  readonly equals?: string | boolean | number
  readonly value?: string | boolean | number | readonly string[]
}

export type Assignees = {
  readonly kind: 'members' | 'creator' | 'role'
  readonly mode: 'replace' | 'add'
  readonly roleId?: string
  readonly memberIds?: readonly string[]
  readonly onlyIfUnassigned?: boolean
}

export type Recipient = {
  readonly kind:
    | 'members'
    | 'roles'
    | 'record_assignees'
    | 'trigger_node_assignees'
    | 'active_node_assignees'
    | 'followers'
    | 'creator'
    | 'trigger_actor'
  readonly memberIds?: readonly string[]
  readonly roleIds?: readonly string[]
  readonly addedOnly?: boolean
}

export type Step = {
  readonly kind:
    | 'set_fields'
    | 'transition_status'
    | 'set_dates'
    | 'set_assignees'
    | 'create_record'
    | 'send_notification'
    | 'send_channel_message'
    | 'send_metric_digest'
  readonly typeId?: string
  readonly title?: string
  readonly workflowId?: string
  readonly fromStatusId?: string
  readonly toStatusId?: string
  readonly values?: Readonly<Record<string, unknown>>
  readonly startDate?: string
  readonly dueDate?: string
  readonly recipients?: readonly Recipient[]
  readonly assignees?: Assignees
  readonly notificationTemplate?: {
    readonly title: string
    readonly paragraphs?: readonly string[]
    readonly fields?: readonly {
      readonly label: string
      readonly fieldId: string
    }[]
  }
  readonly channelId?: string
  readonly charts?: readonly object[]
  readonly memberIds?: readonly string[]
}

export type RuleInput = {
  readonly expectedRevision: number
  readonly name: string
  readonly installationId: string
  readonly enabled: boolean
  readonly trigger: Trigger
  readonly conditionMatch: 'all' | 'any'
  readonly conditions: readonly Condition[]
  readonly actions: readonly Step[]
}

export type Rule = Omit<RuleInput, 'expectedRevision'> & {
  readonly id: string
  readonly revision: number
}

export type Template = {
  readonly id: string
  readonly name: string
  readonly trigger: Trigger
  readonly actions: readonly Step[]
  readonly rule?: Rule
}

export type Catalog = {
  readonly configRevision: number
  readonly templates: readonly Template[]
  readonly executors: readonly Executor[]
  readonly rules: readonly Rule[]
}

type Outcome = {
  readonly status: 'succeeded' | 'skipped' | 'failed' | 'would_apply'
  readonly reasonCode?: string
}

export type StepResult = Outcome & {
  readonly kind: Step['kind']
  readonly resultRecordId?: string
  readonly assigneeResult?: {
    readonly assignedCount: number
    readonly excludedCount: number
  }
  readonly recipientResolution?: readonly {
    readonly memberIds: readonly string[]
    readonly skipped: readonly { readonly reasonCode: string }[]
  }[]
  readonly channelDelivery?: {
    readonly status:
      'pending' | 'leased' | 'retrying' | 'delivered' | 'failed' | 'canceled'
  }
}

export type Result = Outcome & {
  readonly ruleId: string
  readonly ruleRevision: number
  readonly sourceRecordId?: string
  readonly steps?: readonly StepResult[]
}

export type Run = Result & {
  readonly id: string
  readonly processedAt: string
  readonly resultRecordId?: string
  readonly channelDelivery?: StepResult['channelDelivery']
}

export type Refusal =
  | 'stale'
  | 'staleTemplate'
  | 'activated'
  | 'forbidden'
  | 'gone'
  | 'noEvent'
  | 'invalid'
  | 'failed'
  | 'authority'
  | 'noAssignees'
  | 'noAssignmentRight'
  | 'invalidAssignee'
  | 'invalidDates'

type FoundItem = {
  readonly id: string
  readonly title: string
  readonly displayCode?: string
}
export type Event = {
  readonly id: string
  readonly type: string
  readonly occurredAt: string
}

type Page<T> = { readonly items: readonly T[]; readonly nextCursor?: string }

// Bound to one project. Settings draft operations never touch this port.
export type AutomationApi = {
  readonly list: (signal: CancellationSignal) => Promise<Catalog | null>
  readonly members: (signal: CancellationSignal) => Promise<readonly Member[]>
  readonly get: (
    id: string,
    signal: CancellationSignal,
  ) => Promise<Rule | Refusal>
  readonly revision: (
    id: string,
    revision: number,
    signal: CancellationSignal,
  ) => Promise<Rule>
  readonly put: (id: string, input: RuleInput) => Promise<Rule | Refusal>
  readonly pause: (rule: Rule) => Promise<Rule | Refusal>
  readonly remove: (rule: Rule) => Promise<undefined | Refusal>
  readonly activate: (
    presetId: string,
    installationId: string,
    expectedConfigRevision: number,
  ) => Promise<Rule | Refusal>
  readonly runs: (
    id: string,
    cursor: string | undefined,
    signal: CancellationSignal,
    limit?: number,
  ) => Promise<Page<Run>>
  readonly search: (
    query: string,
    typeId: string,
    signal: CancellationSignal,
  ) => Promise<readonly FoundItem[]>
  readonly events: (
    recordId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<Page<Event>>
  readonly preview: (
    rule: Rule,
    eventId: string,
    signal: CancellationSignal,
  ) => Promise<Result | Refusal>
}
