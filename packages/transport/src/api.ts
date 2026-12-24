import * as z from 'zod/mini'
import type { components, operations } from './contract'
import {
  createTransport,
  HttpError,
  type Cancellation,
  type Operation,
} from './index'

type Schemas = components['schemas']
type Query<Id extends keyof operations> = operations[Id] extends {
  parameters: { query?: infer Parameters }
}
  ? NonNullable<Parameters>
  : never
type Body<Id extends keyof operations> = operations[Id] extends {
  requestBody: { content: { 'application/json': infer Json } }
}
  ? Json
  : never

const id = z.string().check(z.regex(/^[a-zA-Z0-9_.-]{1,128}$/))
const moment = z.iso.datetime({ offset: true })
const positiveRevision = z.int().check(z.positive())
const memberSession: z.ZodMiniType<Schemas['MemberSession']> = z.object({
  tenantId: id,
  memberId: id,
  name: z.string(),
  tenantAdmin: z.boolean(),
  expiresAt: z.string(),
  // It goes into a header.
  csrfToken: z.string().check(z.regex(/^[\x21-\x7e]+$/)),
})
const invitation: z.ZodMiniType<Schemas['PasswordSetupInvitation']> = z.object({
  tenantName: z.string().check(z.minLength(1)),
  memberName: z.string().check(z.minLength(1)),
  login: z.string().check(z.minLength(1)),
  expiresAt: z.string(),
})

const spaceIconKey = z.enum([
  '',
  'building',
  'code',
  'film',
  'layers',
  'rocket',
  'shapes',
])
const spaceBaseTimeZone = z.string().check(z.minLength(1), z.maxLength(128))
// The answers below hold more than the app reads.
const space: z.ZodMiniType<
  Pick<Schemas['Space'], 'id' | 'name' | 'role' | 'iconKey'>
> = z.object({
  id,
  name: z.string(),
  role: z.enum(['admin', 'member']),
  iconKey: z.exactOptional(spaceIconKey),
})
const spaceSettings: z.ZodMiniType<Schemas['SpaceSettings']> = z.object({
  spaceId: id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  iconKey: spaceIconKey,
  baseTimeZone: spaceBaseTimeZone,
  showLateNodes: z.boolean(),
  revision: positiveRevision,
})
const spaceRecycleBinEntry: z.ZodMiniType<Schemas['SpaceRecycleBinEntry']> =
  z.object({
    id,
    name: z.string(),
    revision: positiveRevision,
    deletedAt: z.exactOptional(moment),
    deletedByMemberId: z.exactOptional(id),
  })
const spaceRecycleBinPage: z.ZodMiniType<Schemas['SpaceRecycleBinPage']> =
  z.object({
    items: z.array(spaceRecycleBinEntry),
    nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
  })
const projectRecycleBinEntry: z.ZodMiniType<Schemas['ProjectRecycleBinEntry']> =
  z.object({
    id,
    spaceId: id,
    name: z.string(),
    revision: positiveRevision,
    deletedAt: z.exactOptional(moment),
    deletedByMemberId: z.exactOptional(id),
  })
const projectRecycleBinPage: z.ZodMiniType<Schemas['ProjectRecycleBinPage']> =
  z.object({
    items: z.array(projectRecycleBinEntry),
    nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
  })
const project: z.ZodMiniType<
  Pick<Schemas['Project'], 'id' | 'name' | 'spaceId'>
> = z.object({ id, name: z.string(), spaceId: id })
type Template = Pick<
  Schemas['ProjectTemplate'],
  'id' | 'name' | 'description' | 'spaceId' | 'revision'
> &
  Partial<Pick<Schemas['ProjectTemplate'], 'sampleDataAvailable'>>
const projectTemplate: z.ZodMiniType<Template> = z.object({
  id,
  name: z.string(),
  description: z.exactOptional(z.string()),
  spaceId: z.exactOptional(id),
  revision: z.exactOptional(z.int().check(z.positive())),
  sampleDataAvailable: z.exactOptional(z.boolean()),
})
const spaces = z.object({ items: z.array(space) })
const projects = z.object({ items: z.array(project) })
const projectTemplates = z.object({ items: z.array(projectTemplate) })
// The server leaves out a default value, which the generated type does not say.
type Module = Pick<
  Schemas['ProjectModule'],
  'id' | 'typeId' | 'name' | 'icon'
> &
  Partial<Pick<Schemas['ProjectModule'], 'hidden'>>
const module: z.ZodMiniType<Module> = z.object({
  id,
  typeId: id,
  name: z.string().check(z.minLength(1)),
  icon: z.exactOptional(
    z.enum(['layers', 'list', 'board', 'box', 'bookmark', 'clipboard']),
  ),
  hidden: z.exactOptional(z.boolean()),
})
const recordType: z.ZodMiniType<
  Pick<Schemas['RecordType'], 'id' | 'name' | 'isTask' | 'overallSchedule'>
> = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  isTask: z.boolean(),
  overallSchedule: z.exactOptional(
    z.object({
      dateRangeFieldId: id,
      estimateFieldId: id,
      roleIds: z.array(id),
    }),
  ),
})
const projectRole = z.enum(['admin', 'editor', 'viewer'])
const workspace = z.object({
  project,
  role: projectRole,
  types: z.array(recordType),
  modules: z.array(module),
})
const spaceRole = z.enum(['admin', 'member'])
const candidate: z.ZodMiniType<Schemas['Member']> = z.object({
  id,
  name: z.string(),
})
const projectMember: z.ZodMiniType<Schemas['ProjectMember']> = z.object({
  id,
  name: z.string(),
  role: projectRole,
})
const spaceMember: z.ZodMiniType<Schemas['SpaceMember']> = z.object({
  id,
  name: z.string(),
  role: spaceRole,
})
const candidates = z.object({ items: z.array(candidate) })
const projectMembers = z.object({ items: z.array(projectMember) })
const spaceMembers = z.object({ items: z.array(spaceMember) })

const scalar = z.union([
  z.string(),
  z.boolean(),
  z.number(),
  z.array(z.string()),
  z.strictObject({ startDate: z.iso.date(), endDate: z.iso.date() }),
])
const fieldValue: z.ZodMiniType<Schemas['FieldValue']> = z.union([
  scalar,
  z.array(z.record(id, scalar)),
])
const recordId = z.uuidv7()
const recordRevision = z.string().check(z.regex(/^[0-9a-f]{64}$/))
type FormField = Pick<
  Schemas['Field'],
  'id' | 'name' | 'helpText' | 'kind' | 'required' | 'options'
> & {
  formula?: Pick<Schemas['FieldFormula'], 'resultKind'>
}
const field = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  helpText: z.exactOptional(z.string()),
  kind: z.enum([
    'text',
    'rich_text',
    'number',
    'select',
    'boolean',
    'multi_select',
    'tags',
    'percentage',
    'date',
    'date_range',
    'url',
    'member',
    'multi_member',
    'attachment',
    'compound',
    'formula',
  ]),
  required: z.exactOptional(z.boolean()),
  options: z.exactOptional(z.array(z.object({ id, label: z.string() }))),
  formula: z.exactOptional(
    z.object({ resultKind: z.enum(['number', 'text', 'boolean', 'date']) }),
  ),
})
const stepField: z.ZodMiniType<FormField> = field
const formField: z.ZodMiniType<FormField & { readOnly: boolean }> = z.extend(
  field,
  { readOnly: z.boolean() },
)
const transition = z.object({ from: id, to: id })
const record: z.ZodMiniType<
  Pick<
    Schemas['WorkItemSnapshot'],
    | 'id'
    | 'displayCode'
    | 'typeId'
    | 'title'
    | 'status'
    | 'values'
    | 'schedule'
    | 'assigneeIds'
    | 'hasNodeFlow'
    | 'revision'
  > & {
    workflow?: {
      statuses: Pick<Schemas['WorkflowStatus'], 'id' | 'name' | 'category'>[]
      transitions: Schemas['WorkflowTransition'][]
    }
    flowTransitions?: (Schemas['WorkflowTransition'] & {
      form?: { name: string; fields: FormField[] }
    })[]
  }
> = z.object({
  id: recordId,
  displayCode: z.exactOptional(z.string().check(z.minLength(1))),
  typeId: id,
  title: z.string().check(z.minLength(1)),
  status: id,
  values: z.record(id, fieldValue),
  schedule: z.exactOptional(
    z.object({
      startDate: z.exactOptional(z.iso.date()),
      dueDate: z.exactOptional(z.iso.date()),
      estimateMinutes: z.exactOptional(z.int().check(z.nonnegative())),
    }),
  ),
  assigneeIds: z.array(id),
  hasNodeFlow: z.exactOptional(z.boolean()),
  workflow: z.exactOptional(
    z.object({
      statuses: z.array(
        z.object({
          id,
          name: z.string().check(z.minLength(1)),
          category: z.enum(['todo', 'in_progress', 'done']),
        }),
      ),
      transitions: z.array(transition),
    }),
  ),
  flowTransitions: z.exactOptional(
    z.array(
      z.extend(transition, {
        form: z.exactOptional(
          z.object({ name: z.string(), fields: z.array(stepField) }),
        ),
      }),
    ),
  ),
  revision: recordRevision,
})
const recordForm = z.object({ typeId: id, fields: z.array(formField) })
// The form of an item that does not exist yet.
const requiredWhen = z.exactOptional(
  z.object({ fieldId: id, equals: z.union([z.boolean(), z.string()]) }),
)
const createForm: z.ZodMiniType<
  Pick<Schemas['RecordForm'], 'configRevision' | 'conditionValues'> & {
    fields: (FormField & {
      readOnly: boolean
      defaultValue?: Schemas['FieldValue']
      requiredWhen?: Schemas['ProjectFormCondition']
    })[]
    crossSpaceFields?: Pick<
      Schemas['RecordCrossSpaceField'],
      'name' | 'required'
    >[]
    businessLine?: Pick<
      Schemas['RecordBusinessLineCreateForm'],
      'createMode' | 'defaultBusinessLineId' | 'requiredWhen'
    >
  }
> = z.object({
  configRevision: z.int().check(z.positive()),
  conditionValues: z.exactOptional(
    z.record(id, z.union([z.boolean(), z.string()])),
  ),
  fields: z.array(
    z.extend(field, {
      readOnly: z.boolean(),
      defaultValue: z.exactOptional(fieldValue),
      requiredWhen,
    }),
  ),
  crossSpaceFields: z.exactOptional(
    z.array(z.object({ name: z.string(), required: z.boolean() })),
  ),
  businessLine: z.exactOptional(
    z.object({
      createMode: z.enum(['optional', 'required', 'hidden']),
      defaultBusinessLineId: z.exactOptional(id),
      requiredWhen,
    }),
  ),
})
const comment: z.ZodMiniType<Schemas['RecordComment']> = z.object({
  id: z.uuid(),
  recordId,
  body: z.string(),
  authorMemberId: z.exactOptional(id),
  revision: z.int().check(z.positive()),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  mentionMemberIds: z.array(id),
})
const commentPage = z.object({
  items: z.array(comment),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})

const historyPage = z.object({
  items: z.array(
    z.object({
      id,
      type: z.string().check(z.minLength(1)),
      occurredAt: z.iso.datetime({ offset: true }),
      actor: z.object({
        id: z.string(),
        name: z.string(),
        kind: z.exactOptional(z.enum(['member', 'application', 'system'])),
      }),
      data: z.record(z.string(), z.unknown()),
      changes: z.exactOptional(
        z.array(
          z.object({
            field: z.string().check(z.minLength(1)),
            fieldId: z.exactOptional(id),
            // The opinion of a review is an object of its own.
            before: z.unknown(),
            after: z.unknown(),
          }),
        ),
      ),
    }),
  ),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})

// Minutes as a decimal number.
const minutes = z.string().check(z.regex(/^\d+(?:\.\d+)?$/))
const count = z.int().check(z.nonnegative())
const workloadPage = z.object({
  days: z.array(z.object({ date: z.iso.date(), working: z.boolean() })),
  members: z.array(
    z.object({
      memberId: id,
      name: z.string(),
      scheduledCount: count,
      incompleteCount: count,
      unscheduledCount: count,
      allocatedMinutes: z.exactOptional(minutes),
    }),
  ),
  items: z.array(
    z.object({
      memberId: id,
      projectId: id,
      projectName: z.string(),
      recordId,
      recordTitle: z.string(),
      kind: z.enum(['node', 'work_item', 'subtask']),
      nodeId: z.exactOptional(id),
      name: z.string(),
      scheduleStatus: z.enum(['scheduled', 'incomplete', 'unscheduled']),
      plannedStartDate: z.exactOptional(z.iso.date()),
      plannedDueDate: z.exactOptional(z.iso.date()),
      estimatedMinutes: z.exactOptional(count),
      allocatedMinutes: z.exactOptional(minutes),
      segments: z.array(
        z.object({
          startDate: z.exactOptional(z.iso.date()),
          dueDate: z.exactOptional(z.iso.date()),
          estimatedMinutes: z.exactOptional(count),
        }),
      ),
    }),
  ),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
type Notification = Schemas['MemberNotification']
type AccessNotification = Schemas['MemberSpaceAccessNotification']
type NotificationContent = Pick<
  Schemas['NotificationContent'],
  'title' | 'paragraphs' | 'fields'
> & { link?: Pick<Schemas['NotificationLink'], 'archived' | 'recycleBin'> }
type NotificationKind = NonNullable<Query<'listMemberNotifications'>['kind']>
type AgentKind = Schemas['MemberAgentNotification']['kind']
// What the kind alone says, and what the server words.
type PlainKind = AgentKind | 'node_consent_revoked'
const anyNotification = z.object({
  id,
  projectId: z.exactOptional(id),
  recordId: z.exactOptional(recordId),
  triggerActor: z.exactOptional(
    z.object({
      kind: z.enum(['member', 'application', 'system']),
      id: z.exactOptional(id),
      name: z.exactOptional(z.string()),
    }),
  ),
  latestAt: moment,
  mergeCount: z.int().check(z.positive()),
  readAt: z.exactOptional(moment),
})
const notification: z.ZodMiniType<
  Pick<Notification, 'id' | 'latestAt' | 'mergeCount' | 'readAt'> & {
    projectId?: string
    recordId?: string
    triggerActor?: Schemas['MemberNotificationActor']
  } & (
      | Pick<AccessNotification, 'kind' | 'spaceId' | 'status'>
      | { kind: PlainKind }
      | {
          kind: Exclude<
            NotificationKind,
            AccessNotification['kind'] | PlainKind
          >
          content: NotificationContent
        }
    )
> = z.discriminatedUnion('kind', [
  z.extend(anyNotification, {
    kind: z.enum(['space_access_review', 'space_access_result']),
    spaceId: id,
    status: z.enum(['pending', 'approved', 'rejected', 'superseded']),
  }),
  z.extend(anyNotification, {
    kind: z.enum([
      'agent_question',
      'agent_completed',
      'agent_failed',
      'node_consent_revoked',
    ]),
  }),
  z.extend(anyNotification, {
    kind: z.enum([
      'automation_work_item',
      'followed_work_item',
      'comment_mention',
      'metric_digest',
      'review_issue',
      'record_import_completed',
    ]),
    content: z.object({
      title: z.string(),
      paragraphs: z.exactOptional(z.array(z.string())),
      fields: z.exactOptional(
        z.array(z.object({ label: z.string(), value: z.string() })),
      ),
      link: z.exactOptional(
        z.object({
          archived: z.exactOptional(z.literal(true)),
          recycleBin: z.exactOptional(z.literal(true)),
        }),
      ),
    }),
  }),
])
const unreadCount = z.int().check(z.nonnegative())
const notifications = z.object({
  items: z.array(notification),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
  unreadCount,
})
const unread = z.object({ unreadCount })
const marked = z.object({ markedCount: unreadCount })
// The version that the person saw. A newer one stays unread.
const seenVersion = { mergeCount: z.int().check(z.positive()) }
const seen = z.strictObject(seenVersion)
const seenTogether = z.strictObject({
  items: z
    .array(z.strictObject({ id, ...seenVersion }))
    .check(z.minLength(1), z.maxLength(100)),
})

type FoundItem = Schemas['SearchItemFields']
const found = z.object({
  id,
  kind: z.enum(['work_item', 'view', 'chart', 'dashboard', 'project']),
  projectId: z.exactOptional(id),
  spaceId: id,
  title: z.string(),
  statusCategory: z.exactOptional(z.string()),
  matchedScopes: z.array(z.enum(['title', 'description', 'comment'])),
  // The ranges count code points of the text, the end excluded.
  snippet: z.object({
    text: z.string(),
    highlights: z.array(
      z.object({
        start: z.int().check(z.nonnegative()),
        end: z.int().check(z.positive()),
      }),
    ),
  }),
}) satisfies z.ZodMiniType<
  Pick<
    FoundItem,
    | 'id'
    | 'kind'
    | 'projectId'
    | 'spaceId'
    | 'title'
    | 'statusCategory'
    | 'matchedScopes'
    | 'snippet'
  >
>
const searchResult = z.object({
  groups: z.array(
    z.object({
      category: z.enum(['work_items', 'views', 'charts', 'projects']),
      items: z.array(found),
      nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
    }),
  ),
})
const recentItems = z.object({ items: z.array(found) })
const searchQuestion: z.ZodMiniType<
  Pick<
    Body<'globalSearch'>,
    'query' | 'categories' | 'includeCompleted' | 'limit'
  >
> = z.strictObject({
  query: z.string().check(z.minLength(1), z.maxLength(200)),
  categories: z.array(z.enum(['work_items', 'projects'])),
  includeCompleted: z.boolean(),
  limit: z.int().check(z.gte(1), z.lte(100)),
})
const visited: z.ZodMiniType<Body<'recordRecentSearchItem'>> = z.strictObject({
  kind: z.literal('work_item'),
  projectId: id,
  id: recordId,
})

const workloadQuery: z.ZodMiniType<
  Pick<
    Body<'querySpaceWorkloadTimeline'>,
    | 'scope'
    | 'memberIds'
    | 'dateRange'
    | 'search'
    | 'includeUnscheduled'
    | 'onlyScheduledMembers'
    | 'memberSort'
    | 'limit'
    | 'cursor'
  >
> = z.strictObject({
  scope: z.literal('team'),
  memberIds: z.array(id).check(z.minLength(1), z.maxLength(100)),
  dateRange: z.strictObject({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  }),
  search: z.exactOptional(z.string().check(z.minLength(1), z.maxLength(200))),
  includeUnscheduled: z.boolean(),
  onlyScheduledMembers: z.boolean(),
  memberSort: z.exactOptional(
    z.enum([
      'allocated_minutes_asc',
      'allocated_minutes_desc',
      'scheduled_work_items_asc',
      'scheduled_work_items_desc',
    ]),
  ),
  limit: z.int().check(z.gte(1), z.lte(200)),
  cursor: z.exactOptional(z.string().check(z.minLength(1))),
})

const schedule = z.strictObject({
  startDate: z.exactOptional(z.iso.date()),
  dueDate: z.exactOptional(z.iso.date()),
  estimateMinutes: z.exactOptional(z.int().check(z.gte(0), z.lte(525_600))),
})
const changedTitle = z.string().check(z.minLength(1), z.maxLength(200))
const changedValues = z.record(id, z.nullable(fieldValue))
const owners = z.array(id).check(z.maxLength(50))
const recordChange: z.ZodMiniType<
  Pick<
    Body<'updateRecord'>,
    | 'revision'
    | 'title'
    | 'status'
    | 'values'
    | 'transitionValues'
    | 'schedule'
    | 'assigneeIds'
  >
> = z.strictObject({
  revision: recordRevision,
  title: z.exactOptional(changedTitle),
  status: z.exactOptional(id),
  values: z.exactOptional(changedValues),
  transitionValues: z.exactOptional(changedValues),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(owners),
})
const newRecord: z.ZodMiniType<
  Pick<
    Body<'createRecord'>,
    | 'typeId'
    | 'expectedConfigRevision'
    | 'title'
    | 'values'
    | 'schedule'
    | 'assigneeIds'
  >
> = z.strictObject({
  typeId: id,
  expectedConfigRevision: z.int().check(z.positive()),
  title: changedTitle,
  values: z.exactOptional(changedValues),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(owners),
})
const commentText = {
  body: z.string().check(z.trim(), z.minLength(1)),
  mentionMemberIds: z.exactOptional(z.array(id).check(z.maxLength(20))),
}
const newComment: z.ZodMiniType<Body<'createRecordComment'>> =
  z.strictObject(commentText)
const correctedComment: z.ZodMiniType<Body<'updateRecordComment'>> =
  z.strictObject({ ...commentText, revision: z.int().check(z.positive()) })

const projectRoleChange: z.ZodMiniType<Body<'setProjectMember'>> =
  z.strictObject({ role: projectRole })
const spaceRoleChange: z.ZodMiniType<Body<'setSpaceMember'>> = z.strictObject({
  role: spaceRole,
})
const placeName = z.string().check(z.trim(), z.minLength(1), z.maxLength(120))
const newSpace: z.ZodMiniType<Body<'createSpace'>> = z.strictObject({
  name: placeName,
})
const spaceSettingsChange: z.ZodMiniType<Body<'updateSpaceSettings'>> =
  z.strictObject({
    name: placeName,
    iconKey: spaceIconKey,
    baseTimeZone: spaceBaseTimeZone,
    showLateNodes: z.boolean(),
    expectedRevision: positiveRevision,
  })
const recycleSpaceInput: z.ZodMiniType<Body<'recycleSpace'>> = z.strictObject({
  revision: positiveRevision,
  confirmName: z.string().check(z.minLength(1), z.maxLength(120)),
})
const restoreRecycleBinInput: z.ZodMiniType<
  Body<'restoreSpaceFromRecycleBin'>
> = z.strictObject({
  revision: positiveRevision,
})
type NewProject = Pick<
  Body<'createProject'>,
  'name' | 'spaceId' | 'templateId' | 'templateRevision'
> &
  Partial<Pick<Body<'createProject'>, 'includeSampleData'>>
const newProject: z.ZodMiniType<NewProject> = z.strictObject({
  name: placeName,
  spaceId: id,
  templateId: z.exactOptional(id),
  templateRevision: z.exactOptional(z.int().check(z.nonnegative())),
  includeSampleData: z.exactOptional(z.boolean()),
})

const secret = z.string().check(z.minLength(1))
const credentials: z.ZodMiniType<Body<'createPasswordSession'>> =
  z.strictObject({
    login: z.string().check(z.minLength(1), z.maxLength(254)),
    password: secret,
  })
const setupToken: z.ZodMiniType<Body<'inspectPasswordSetup'>> = z.strictObject({
  token: secret,
})
const newPassword: z.ZodMiniType<Body<'completePasswordSetup'>> =
  z.strictObject({
    token: secret,
    password: secret,
  })
const passwordChange: z.ZodMiniType<Body<'changeOwnPassword'>> = z.strictObject(
  {
    currentPassword: secret,
    newPassword: secret,
  },
)

const common = {
  browser: true,
  csrf: false,
  timeoutMs: 15_000,
  idempotency: false,
  preconditions: [],
  conflicts: {},
} as const
const nothing = (body: unknown) => body === undefined
const accepts = (schema: z.ZodMiniType) => (body: unknown) =>
  schema.safeParse(body).success
// Each call below reads the value with the schema of its answer.
const json = {
  response: 'json',
  statuses: [200],
  decode: (value: unknown) => value,
} as const
const empty = {
  response: 'empty',
  statuses: [204],
  decode: () => undefined,
} as const

const read = (path: string): Operation => ({
  ...common,
  ...json,
  method: 'GET',
  path,
  validateBody: nothing,
})

const send = (
  method: 'POST' | 'PATCH' | 'PUT',
  path: string,
  schema: z.ZodMiniType,
): Operation => ({
  ...common,
  ...json,
  method,
  path,
  csrf: true,
  validateBody: accepts(schema),
})

const remove = (path: string): Operation => ({
  ...common,
  ...empty,
  method: 'DELETE',
  path,
  csrf: true,
  validateBody: nothing,
})

const session = '/open/v1/auth/session'
const spaceSettingsPath = '/open/v1/spaces/{spaceId}/settings'
const recordPath = '/open/v1/projects/{projectId}/records/{recordId}'
const inbox = '/open/v1/me/notifications'
const conflicts = { stale_revision: 'diff' } as const
const registry = new Map<keyof operations, Operation>([
  ['getMemberSession', read(session)],
  [
    'createPasswordSession',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: session,
      validateBody: accepts(credentials),
    },
  ],
  ['logoutMemberSession', remove(session)],
  [
    'inspectPasswordSetup',
    {
      ...common,
      ...json,
      method: 'POST',
      path: '/open/v1/auth/password-setup:inspect',
      validateBody: accepts(setupToken),
    },
  ],
  [
    'completePasswordSetup',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: '/open/v1/auth/password-setup:complete',
      validateBody: accepts(newPassword),
    },
  ],
  [
    'changeOwnPassword',
    { ...send('PUT', '/open/v1/me/password', passwordChange), ...empty },
  ],
  ['listSpaces', read('/open/v1/spaces')],
  [
    'createSpace',
    { ...send('POST', '/open/v1/spaces', newSpace), statuses: [201] },
  ],
  ['getSpaceSettings', read(spaceSettingsPath)],
  [
    'updateSpaceSettings',
    {
      ...send('PUT', spaceSettingsPath, spaceSettingsChange),
      conflicts: { stale_space_settings_revision: 'diff' },
    },
  ],
  ['getSpaceLifecycle', read('/open/v1/spaces/{spaceId}/lifecycle')],
  [
    'recycleSpace',
    {
      ...send('POST', '/open/v1/spaces/{spaceId}:recycle', recycleSpaceInput),
      preconditions: ['lifecycleRevision'],
    },
  ],
  [
    'listSpaceRecycleBin',
    { ...read('/open/v1/spaces/recycle-bin'), query: ['cursor', 'limit'] },
  ],
  [
    'restoreSpaceFromRecycleBin',
    {
      ...send(
        'POST',
        '/open/v1/spaces/recycle-bin/{spaceId}:restore',
        restoreRecycleBinInput,
      ),
      preconditions: ['lifecycleRevision'],
    },
  ],
  ['listSpaceMembers', read('/open/v1/spaces/{spaceId}/members')],
  [
    'listSpaceMemberCandidates',
    read('/open/v1/spaces/{spaceId}/member-candidates'),
  ],
  [
    'setSpaceMember',
    send(
      'PUT',
      '/open/v1/spaces/{spaceId}/members/{memberId}',
      spaceRoleChange,
    ),
  ],
  ['removeSpaceMember', remove('/open/v1/spaces/{spaceId}/members/{memberId}')],
  [
    'querySpaceWorkloadTimeline',
    // It only reads, but the question is too long for an address.
    send(
      'POST',
      '/open/v1/spaces/{spaceId}/workload-timeline:query',
      workloadQuery,
    ),
  ],
  [
    'listMemberNotifications',
    { ...read(inbox), query: ['cursor', 'limit', 'unreadOnly'] },
  ],
  ['countUnreadMemberNotifications', read(inbox + '/unread-count')],
  [
    'markMemberNotificationRead',
    send('POST', inbox + '/{notificationId}:read', seen),
  ],
  [
    'markMemberNotificationsRead',
    send('POST', inbox + ':mark-all-read', seenTogether),
  ],
  // It only reads, but the question is too long for an address.
  ['globalSearch', send('POST', '/open/v1/search', searchQuestion)],
  ['listRecentSearchItems', read('/open/v1/me/recent-items')],
  [
    'recordRecentSearchItem',
    { ...send('POST', '/open/v1/me/recent-items', visited), ...empty },
  ],
  ['listProjects', read('/open/v1/projects')],
  ['getProjectLifecycle', read('/open/v1/projects/{projectId}/lifecycle')],
  [
    'deleteProject',
    {
      ...common,
      ...json,
      method: 'DELETE',
      path: '/open/v1/projects/{projectId}',
      query: ['revision'],
      csrf: true,
      validateBody: nothing,
    },
  ],
  [
    'listProjectRecycleBin',
    { ...read('/open/v1/projects/recycle-bin'), query: ['cursor', 'limit'] },
  ],
  [
    'restoreProjectFromRecycleBin',
    {
      ...send(
        'POST',
        '/open/v1/projects/recycle-bin/{projectId}:restore',
        restoreRecycleBinInput,
      ),
      preconditions: ['lifecycleRevision'],
    },
  ],
  [
    'createProject',
    {
      ...send('POST', '/open/v1/projects', newProject),
      statuses: [201],
      idempotency: true,
    },
  ],
  ['listProjectTemplates', read('/open/v1/templates')],
  ['getProjectWorkspace', read('/open/v1/projects/{projectId}/workspace')],
  ['listProjectMembers', read('/open/v1/projects/{projectId}/members')],
  [
    'listProjectMemberCandidates',
    read('/open/v1/projects/{projectId}/member-candidates'),
  ],
  [
    'setProjectMember',
    send(
      'PUT',
      '/open/v1/projects/{projectId}/members/{memberId}',
      projectRoleChange,
    ),
  ],
  [
    'removeProjectMember',
    remove('/open/v1/projects/{projectId}/members/{memberId}'),
  ],
  ['getRecord', read(recordPath)],
  ['getRecordDetailForm', read(recordPath + '/detail-form')],
  [
    'getCreateRecordForm',
    read('/open/v1/projects/{projectId}/record-types/{typeId}/create-form'),
  ],
  [
    'createRecord',
    {
      ...send('POST', '/open/v1/projects/{projectId}/records', newRecord),
      statuses: [201],
      idempotency: true,
      preconditions: ['expectedConfigRevision'],
      conflicts: { stale_config_revision: 'diff' },
    },
  ],
  [
    'updateRecord',
    {
      ...send('PATCH', recordPath, recordChange),
      preconditions: ['workItemRevision'],
      conflicts,
    },
  ],
  [
    'listRecordHistory',
    { ...read(recordPath + '/history'), query: ['cursor'] },
  ],
  [
    'listRecordComments',
    { ...read(recordPath + '/comments'), query: ['cursor'] },
  ],
  [
    'createRecordComment',
    {
      ...send('POST', recordPath + '/comments', newComment),
      statuses: [201],
      idempotency: true,
    },
  ],
  [
    'updateRecordComment',
    {
      ...send('PATCH', recordPath + '/comments/{commentId}', correctedComment),
      preconditions: ['commentRevision'],
      conflicts,
    },
  ],
])

type RecordParams = { projectId: string; recordId: string }

// The calls of the public API. The CSRF token of the session stays in here.
export function createApi() {
  let csrf: string | undefined
  const request = createTransport(registry, () => csrf)
  return {
    // `null`: nobody is signed in.
    readSession: async (signal: Cancellation) => {
      try {
        const { value } = await request('getMemberSession', { signal })
        const { tenantId, memberId, name, csrfToken } =
          memberSession.parse(value)
        // A newer reading owns the token once this one is cancelled.
        if (!signal.aborted) csrf = csrfToken
        return { tenantId, memberId, name }
      } catch (error) {
        if (!signal.aborted) csrf = undefined
        if (error instanceof HttpError && error.status === 401) return null
        throw error
      }
    },
    signIn: async (body: Body<'createPasswordSession'>) => {
      await request('createPasswordSession', { body })
    },
    signOut: async () => {
      await request('logoutMemberSession')
      csrf = undefined
    },
    inspectInvitation: async (
      body: Body<'inspectPasswordSetup'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('inspectPasswordSetup', { body, signal })
      return invitation.parse(value)
    },
    setPassword: async (body: Body<'completePasswordSetup'>) => {
      await request('completePasswordSetup', { body })
    },
    changePassword: async (body: Body<'changeOwnPassword'>) => {
      await request('changeOwnPassword', { body })
    },
    listSpaces: async (signal: Cancellation) => {
      const { value } = await request('listSpaces', { signal })
      return spaces.parse(value).items
    },
    createSpace: async (body: Body<'createSpace'>) => {
      const { value } = await request('createSpace', { body })
      return space.parse(value)
    },
    readSpaceSettings: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('getSpaceSettings', {
        params: { spaceId },
        signal,
      })
      return spaceSettings.parse(value)
    },
    changeSpaceSettings: async (
      spaceId: string,
      body: Body<'updateSpaceSettings'>,
    ) => {
      const { value } = await request('updateSpaceSettings', {
        params: { spaceId },
        body,
      })
      return spaceSettings.parse(value)
    },
    readSpaceLifecycle: async (spaceId: string, signal?: Cancellation) => {
      const { value } = await request('getSpaceLifecycle', {
        params: { spaceId },
        ...(signal && { signal }),
      })
      return spaceRecycleBinEntry.parse(value)
    },
    recycleSpace: async (spaceId: string, body: Body<'recycleSpace'>) => {
      const { value } = await request('recycleSpace', {
        params: { spaceId },
        body,
      })
      return spaceRecycleBinEntry.parse(value)
    },
    listSpaceRecycleBin: async (
      { cursor, limit }: { cursor?: string; limit?: number },
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpaceRecycleBin', {
        query: {
          ...(limit !== undefined && { limit: String(limit) }),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return spaceRecycleBinPage.parse(value)
    },
    restoreSpaceFromRecycleBin: async (
      spaceId: string,
      body: Body<'restoreSpaceFromRecycleBin'>,
    ) => {
      const { value } = await request('restoreSpaceFromRecycleBin', {
        params: { spaceId },
        body,
      })
      return spaceRecycleBinEntry.parse(value)
    },
    listNotifications: async (
      { cursor, unreadOnly }: { cursor?: string; unreadOnly: boolean },
      signal?: Cancellation,
    ) => {
      const { value } = await request('listMemberNotifications', {
        query: {
          limit: unreadOnly ? '100' : '30',
          ...(cursor !== undefined && { cursor }),
          ...(unreadOnly && { unreadOnly: 'true' }),
        },
        ...(signal && { signal }),
      })
      return notifications.parse(value)
    },
    countUnread: async (signal: Cancellation) => {
      const { value } = await request('countUnreadMemberNotifications', {
        signal,
      })
      return unread.parse(value).unreadCount
    },
    markRead: async (
      notificationId: string,
      body: Body<'markMemberNotificationRead'>,
    ) => {
      const { value } = await request('markMemberNotificationRead', {
        params: { notificationId },
        body,
      })
      return notification.parse(value)
    },
    // Resolves to how many of them the server took.
    markAllRead: async (body: Body<'markMemberNotificationsRead'>) => {
      const { value } = await request('markMemberNotificationsRead', { body })
      return marked.parse(value).markedCount
    },
    search: async (
      body: z.input<typeof searchQuestion>,
      signal: Cancellation,
    ) => {
      const { value } = await request('globalSearch', { body, signal })
      return searchResult.parse(value).groups
    },
    listRecent: async (signal: Cancellation) => {
      const { value } = await request('listRecentSearchItems', { signal })
      return recentItems.parse(value).items
    },
    recordVisit: async (body: z.input<typeof visited>) => {
      await request('recordRecentSearchItem', { body })
    },
    listSpaceMembers: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('listSpaceMembers', {
        params: { spaceId },
        signal,
      })
      return spaceMembers.parse(value).items
    },
    listSpaceCandidates: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('listSpaceMemberCandidates', {
        params: { spaceId },
        signal,
      })
      return candidates.parse(value).items
    },
    setSpaceMember: async (
      params: { spaceId: string; memberId: string },
      body: Body<'setSpaceMember'>,
    ) => {
      const { value } = await request('setSpaceMember', { params, body })
      return spaceMember.parse(value)
    },
    removeSpaceMember: async (params: {
      spaceId: string
      memberId: string
    }) => {
      await request('removeSpaceMember', { params })
    },
    queryWorkload: async (
      spaceId: string,
      body: z.input<typeof workloadQuery>,
      signal: Cancellation,
    ) => {
      const { value } = await request('querySpaceWorkloadTimeline', {
        params: { spaceId },
        body,
        signal,
      })
      return workloadPage.parse(value)
    },
    listProjects: async (signal: Cancellation) => {
      const { value } = await request('listProjects', { signal })
      return projects.parse(value).items
    },
    readProjectLifecycle: async (projectId: string, signal?: Cancellation) => {
      const { value } = await request('getProjectLifecycle', {
        params: { projectId },
        ...(signal && { signal }),
      })
      return projectRecycleBinEntry.parse(value)
    },
    deleteProject: async (projectId: string, revision: number) => {
      const valid = positiveRevision.parse(revision)
      const { value } = await request('deleteProject', {
        params: { projectId },
        query: { revision: String(valid) },
      })
      return projectRecycleBinEntry.parse(value)
    },
    listProjectRecycleBin: async (
      { cursor, limit }: { cursor?: string; limit?: number },
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectRecycleBin', {
        query: {
          ...(limit !== undefined && { limit: String(limit) }),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return projectRecycleBinPage.parse(value)
    },
    restoreProjectFromRecycleBin: async (
      projectId: string,
      body: Body<'restoreProjectFromRecycleBin'>,
    ) => {
      const { value } = await request('restoreProjectFromRecycleBin', {
        params: { projectId },
        body,
      })
      return projectRecycleBinEntry.parse(value)
    },
    listProjectTemplates: async (signal: Cancellation) => {
      const { value } = await request('listProjectTemplates', { signal })
      return projectTemplates.parse(value).items
    },
    createProject: async (
      idempotencyKey: string,
      body: z.input<typeof newProject>,
    ) => {
      const { value } = await request('createProject', {
        idempotencyKey,
        body,
      })
      return project.parse(value)
    },
    readWorkspace: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectWorkspace', {
        params: { projectId },
        signal,
      })
      return workspace.parse(value)
    },
    listMembers: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listProjectMembers', {
        params: { projectId },
        signal,
      })
      return projectMembers.parse(value).items
    },
    listProjectCandidates: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listProjectMemberCandidates', {
        params: { projectId },
        signal,
      })
      return candidates.parse(value).items
    },
    setProjectMember: async (
      params: { projectId: string; memberId: string },
      body: Body<'setProjectMember'>,
    ) => {
      const { value } = await request('setProjectMember', { params, body })
      return projectMember.parse(value)
    },
    removeProjectMember: async (params: {
      projectId: string
      memberId: string
    }) => {
      await request('removeProjectMember', { params })
    },
    readRecord: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecord', { params, signal })
      return record.parse(value)
    },
    readRecordForm: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecordDetailForm', { params, signal })
      return recordForm.parse(value)
    },
    readCreateForm: async (
      params: { projectId: string; typeId: string },
      signal: Cancellation,
    ) => {
      const { value } = await request('getCreateRecordForm', { params, signal })
      return createForm.parse(value)
    },
    createRecord: async (
      projectId: string,
      idempotencyKey: string,
      body: z.input<typeof newRecord>,
    ) => {
      const { value } = await request('createRecord', {
        params: { projectId },
        idempotencyKey,
        body,
      })
      return record.parse(value)
    },
    changeRecord: async (
      params: RecordParams,
      body: z.input<typeof recordChange>,
    ) => {
      const { value } = await request('updateRecord', { params, body })
      return record.parse(value)
    },
    listHistory: async (
      params: RecordParams,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordHistory', {
        params,
        query: cursor === undefined ? {} : { cursor },
        signal,
      })
      return historyPage.parse(value)
    },
    listComments: async (
      params: RecordParams,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordComments', {
        params,
        query: cursor === undefined ? {} : { cursor },
        signal,
      })
      return commentPage.parse(value)
    },
    // The same key sends the same comment again without a second one.
    addComment: async (
      params: RecordParams,
      idempotencyKey: string,
      body: Body<'createRecordComment'>,
    ) => {
      const { value } = await request('createRecordComment', {
        params,
        idempotencyKey,
        body,
      })
      return comment.parse(value)
    },
    correctComment: async (
      params: RecordParams & { commentId: string },
      body: Body<'updateRecordComment'>,
    ) => {
      const { value } = await request('updateRecordComment', { params, body })
      return comment.parse(value)
    },
  }
}
