import type { CancellationSignal } from '@aster/platform'
import type { Definition, Workflow } from '../api'
import type { Condition } from './condition'
import type { Collection, Deadline, Dwell, Schedule } from './schedule'
import type { CollectionTrial, PreviewTarget } from './trial'

export type { Condition } from './condition'
type Channel = {
  readonly id: string
  readonly name: string
  readonly kind: 'webhook' | 'feishu_bot'
}
export type AutomationDefinition = Definition & {
  readonly channels: readonly Channel[]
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
  readonly deadline?: Deadline
  readonly dwell?: Dwell
  readonly collection?: Collection
  readonly schedule?: Schedule
}

export type Context = {
  readonly conditionCount?: number
  readonly previousMove?: Step
  readonly earlierValues?: ReadonlyMap<string, unknown>
  readonly definition: AutomationDefinition
  readonly members: readonly Member[]
  readonly trigger: Trigger
  readonly executor: Executor | undefined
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
  readonly channels: readonly Channel[]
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
  readonly scheduledFor?: string
  readonly sourceEnteredAt?: string
  readonly sourceNodeId?: string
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
  | 'channelGone'
  | 'recipientLost'
  | 'missingItem'
  | 'trialSelector'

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
    target: PreviewTarget,
    signal: CancellationSignal,
  ) => Promise<Result | CollectionTrial<StepResult> | Refusal>
}
