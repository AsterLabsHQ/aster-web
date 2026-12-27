import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { connectDirectory } from '@aster/transport/directory'
import { connectFiles } from '@aster/transport/files'
import { connectInbox } from '@aster/transport/inbox'
import { connectDevelopment } from '@aster/transport/development'
import { connectChanges } from '@aster/transport/changes'
import { connectExport } from '@aster/transport/export'
import { connectImport } from '@aster/transport/import'
import { connectLinks } from '@aster/transport/links'
import { connectMyTime } from '@aster/transport/my-time'
import { connectMyWork } from '@aster/transport/my-work'
import { connectNodes } from '@aster/transport/nodes'
import { connectConfiguration } from '@aster/transport/configuration'
import { connectDefinition } from '@aster/transport/definition'
import { connectMembers } from '@aster/transport/members'
import { connectPeople } from '@aster/transport/people'
import { connectPlaces } from '@aster/transport/places'
import { connectPreferences } from '@aster/transport/preferences'
import {
  connectRecordList,
  connectSavedViews,
} from '@aster/transport/record-list'
import { connectLifecycle, connectRecords } from '@aster/transport/records'
import { connectRecycleBin } from '@aster/transport/recycle-bin'
import { connectSearch } from '@aster/transport/search'
import { connectSecurity } from '@aster/transport/security'
import { connectSession } from '@aster/transport/session'
import { connectSettings } from '@aster/transport/settings'
import { connectSpaceAudit } from '@aster/transport/space-audit'
import { connectUnread } from '@aster/transport/unread'
import { connectWorkTime } from '@aster/transport/work-time'
import { connectWorkload } from '@aster/transport/workload'
import {
  invitation,
  member as session,
  modules,
  projects,
  relations,
  spaces,
  templates,
  types,
} from '../browser/session'
import {
  comments,
  history,
  members,
  record,
  recordForm,
  recordId,
} from '../browser/records'
import { people, workloadPages } from '../browser/workload'
import { timeEntries, timeOverview } from '../browser/my-time'
import { dueDates, summaryOf, workItems } from '../browser/my-work'
import { createForms } from '../browser/creates'
import { recentAnswer, searchAnswer } from '../browser/search'
import { messages as someMessages, otherMessages } from '../browser/inbox'
import {
  exerciseLifecycle,
  lifecycleAnswers,
  lifecycleRequest,
} from './lifecycle-requests'
import { callFiles, fileAnswers, uploadId } from './file-requests'
import {
  callChannels,
  channelRequest,
  channelAnswers,
  channelId,
} from './channel-requests'
import { callImports, importAnswers, importId } from './import-requests'
import { batchId, callHandover, handoverAnswers } from './handover-requests'
import { bulkAnswers, callBulk } from './bulk-requests'
import { callSprints, sprintAnswers, sprintQueries } from './sprint-requests'
import {
  boardId,
  callMetricBoards,
  chartId,
  metricAnswers,
  metricRequest,
} from './metric-requests'
import {
  callPanoramas,
  panoramaAnswers,
  panoramaRequest,
} from './panorama-requests'
import { accessAnswers, accessQueries, callAccess } from './access-requests'
import {
  callOrganization,
  installationId,
  organizationAnswers,
  organizationRequest,
  teamId,
} from './organization-requests'
import {
  callPeopleSettings,
  invitationId,
  peopleAnswers,
  peopleRequest,
} from './organization-people-requests'
import {
  automationAnswers,
  automationRequest,
  callAutomation,
  presetId,
  ruleId,
} from './automation-requests'
import {
  callGroups,
  groupAnswers,
  groupId,
  groupQueries,
} from './group-requests'

type Schema = {
  $ref?: string
  required?: string[]
  properties?: Record<string, Schema>
  allOf?: Schema[]
}
type RequestBody = {
  content: Partial<
    Record<'application/json' | 'multipart/form-data', { schema: Schema }>
  >
}
const methods = ['get', 'post', 'put', 'patch', 'delete'] as const
const answered = comments.map((comment) => ({
  ...comment,
  replyCount: 4,
  actions: ['delete'],
  latestReplies: [
    {
      ...comment,
      id: '7a2d3b45-1c6e-4d9f-8b82-3e4f5a6b7c8e',
      replyCount: undefined,
      parentCommentId: comment.id,
      actions: ['update', 'delete'],
    },
  ],
}))
type Method = (typeof methods)[number]
type Described = {
  operationId: string
  security?: unknown[]
  parameters?: { name: string; in: string }[]
  requestBody?: RequestBody | { $ref: string }
  responses: Record<string, { content?: unknown }>
}
const {
  paths,
  components: { schemas, requestBodies },
} = JSON.parse(
  readFileSync('packages/transport/contract/openapi.json', 'utf8'),
) as {
  paths: Record<
    string,
    Partial<Record<Method, Described>> & {
      // They are for all methods of the path.
      parameters?: Described['parameters']
    }
  >
  components: {
    schemas: Record<string, Schema>
    requestBodies: Record<string, RequestBody>
  }
}
const reaction = {
  key: 'heart',
  count: 1,
  reactedByMe: true,
  memberIds: ['maya'],
}
const operations = new Map(
  Object.entries(paths).flatMap(([path, item]) =>
    methods.flatMap((method) => {
      const operation = item[method]
      if (!operation) return []
      const parameters = [
        ...(item.parameters ?? []),
        ...(operation.parameters ?? []),
      ]
      return [
        [
          operation.operationId,
          { path, method: method.toUpperCase(), operation, parameters },
        ] as const,
      ]
    }),
  ),
)

// The fields of a body, also when it is made of several parts.
function shapeOf(schema: Schema = {}): {
  required: string[]
  properties: string[]
} {
  const named = schema.$ref?.split('/').at(-1)
  const parts = (schema.allOf ?? []).map(shapeOf)
  // OpenAPI 3.1 properties beside a reference extend the referenced object.
  if (named !== undefined) parts.push(shapeOf(schemas[named]))
  return {
    required: [
      ...(schema.required ?? []),
      ...parts.flatMap((part) => part.required),
    ],
    properties: [
      ...Object.keys(schema.properties ?? {}),
      ...parts.flatMap((part) => part.properties),
    ],
  }
}

const { signal } = new AbortController()

afterEach(() => {
  vi.unstubAllGlobals()
})
const [project] = projects
const connectionId = '48aa1150-542b-4b79-b25e-f73f7fa298eb'
const sessionId = '46e3f367-11d0-4ddd-8afe-d6b44318a444'
const email = {
  mode: 'instant' as const,
  kinds: ['comment_mention'],
  timeZone: 'Asia/Shanghai',
  dailyHour: 9,
}
const preferences = { mutedKinds: [], mutedProjectIds: ['apollo'], email }
const viewInput = {
  name: 'Stories',
  typeId: 'story',
  mode: 'list',
  visibility: 'private',
} as const
const savedView = {
  ...viewInput,
  id: 'stories',
  revision: 'a'.repeat(64),
  lifecycleRevision: 'b'.repeat(64),
  descending: false,
  canQuery: true,
  canEdit: true,
  canDelete: true,
  canManageAccess: false,
  canReplaceCriteria: true,
}
const saved = { id: recordId, revision: record.revision }
const capability = {
  id: recordId,
  actions: ['update', 'transition', 'batchUpdate'],
  writableFieldIds: ['effort'],
}
const target = {
  id: recordId,
  status: 'open',
  batchAllowed: true,
  targets: [{ status: 'doing', allowed: true }],
}
const allowed = {
  configRevision: 1,
  canApply: true,
  previewHash: 'a'.repeat(64),
  items: [{ id: recordId, allowed: true }],
}
const candidate = { id: 'bot', name: 'Reviewer', kind: 'agent' }
const spaceSettings = {
  spaceId: 'design',
  name: 'Design',
  iconKey: 'shapes' as const,
  baseTimeZone: 'UTC',
  showLateNodes: false,
  revision: 1,
}
const spaceAuditEntry = {
  id: 'e1',
  type: 'space.membership_updated',
  occurredAt: '2026-12-20T10:00:00Z',
  actor: { kind: 'member' as const, memberId: 'maya', name: 'Maya Patel' },
  resource: { type: 'space_member', id: 'liam', name: 'Liam Lee' },
}
const spaceAuditEntryRaw = {
  ...spaceAuditEntry,
  resource: { ...spaceAuditEntry.resource, revision: 2 },
}
const spaceAuditDetails = {
  memberId: 'liam',
  action: 'added' as const,
  previousRole: '' as const,
  role: 'admin' as const,
}
const spaceLifecycle = {
  id: 'design',
  name: 'Design',
  revision: 2,
}
const recycledSpace = {
  ...spaceLifecycle,
  revision: 3,
  deletedAt: '2026-12-20T10:00:00Z',
  deletedByMemberId: 'maya',
}
const projectLifecycle = {
  id: 'apollo',
  spaceId: 'design',
  name: 'Apollo',
  revision: 2,
}
const recycledProject = {
  ...projectLifecycle,
  revision: 3,
  deletedAt: '2026-12-21T10:00:00Z',
  deletedByMemberId: 'maya',
}
const messages = [...someMessages, ...otherMessages.map(([, one]) => one)]
const businessLines = {
  revision: 1,
  items: [
    {
      id: 'studio',
      name: 'Studio',
      routingKey: 'design',
      position: 0,
      active: true,
      effectiveActive: true,
    },
  ],
}
const workflowSelectionRules = [
  {
    id: 'urgent',
    workflowId: 'default',
    conditions: [{ fieldId: 'urgent', equals: true }],
  },
  { id: 'design', workflowId: 'default', businessLineKey: 'design' },
]
const businessLine = {
  directoryRevision: businessLines.revision,
  options: businessLines.items,
  createMode: 'optional',
  requiredWhen: { fieldId: 'urgent', equals: true },
}
const exportJob = {
  id: recordId,
  status: 'queued',
  format: 'xlsx',
  exportedRows: 0,
  createdAt: '2026-12-26T09:00:00Z',
  expiresAt: '2026-12-27T09:00:00Z',
}
const readyExport = {
  ...exportJob,
  status: 'ready',
  exportedRows: 2,
  totalRows: 2,
  sizeBytes: 500,
}
const exportFile = {
  fileName: 'stories.xlsx',
  sizeBytes: 500,
  sha256: 'a'.repeat(64),
  download: {
    url: 'https://files.test/stories',
    headers: { 'x-file': 'stories' },
    expiresAt: '2026-12-26T09:10:00Z',
  },
}
const developmentLink = {
  id: recordId,
  recordId,
  kind: 'pull_request',
  url: 'https://code.test/team/app/pull/12',
  title: 'Cut the trailer',
  state: 'open',
  createdAt: '2026-12-26T09:00:00Z',
  updatedAt: '2026-12-26T09:00:00Z',
}
const link = { relationId: 'blocks', sourceId: recordId, targetId: recordId }
const choices = [
  { id: 'area', label: 'Area', color: 'pink' },
  {
    id: 'web',
    label: 'Web',
    color: 'brown',
    parentId: 'area',
    disabled: true,
  },
]
const choice = {
  id: 'platform',
  name: 'Platform',
  kind: 'select',
  options: choices,
}
const effortField = {
  id: 'f',
  name: 'F',
  kind: 'number',
  numberFormat: { decimals: 0, grouping: true, style: 'percent', unit: 'net' },
}
const nodeFlow = {
  nodeFlow: {
    nodes: [
      {
        id: 'plan',
        name: 'Plan',
        completion: 'any',
        completionTips: 'Share the plan.',
        formId: 'effort',
      },
    ],
    edges: [{ from: 'plan', to: 'build' }],
  },
  forms: {
    effort: { fields: [effortField, choice] },
  },
  nodes: [
    {
      nodeId: 'plan',
      attempt: 1,
      state: 'active',
      confirmedMemberIds: [],
      submissionRevision: '1'.repeat(64),
      canSubmit: true,
    },
  ],
  attempts: [{ nodeId: 'plan', attempt: 1, votes: [] }],
}
const linkedItem = {
  ...link,
  direction: 'outbound' as const,
  record: { id: recordId, typeId: 'story', title: 'Cut the trailer' },
}
const tenantMemberRow = {
  id: 'maya',
  kind: 'human' as const,
  name: 'Maya Patel',
  active: true,
  status: 'active' as const,
  tenantRole: 'owner' as const,
  login: 'maya.patel',
  loginActivated: true,
  lastLoginAt: '2026-12-01T10:00:00Z',
}
const tenantMemberRaw = {
  ...tenantMemberRow,
  tenantId: 'north',
  tenantAdmin: true,
  revision: 1,
  createdAt: null,
  updatedAt: null,
  joinedAt: null,
  disabledAt: null,
  leftAt: null,
}
const passwordSetupRaw = {
  memberId: 'maya',
  login: 'maya.patel',
  token: 'secret-setup-token',
  url: 'https://aster.example/#password-setup=secret-setup-token',
  expiresAt: '2027-01-01T00:00:00Z',
}
const workTimeEntryId = '01981f3e-0000-7d3a-9c41-000000000010'
const workTimeEntryRow = {
  id: workTimeEntryId,
  workDate: '2026-12-20',
  minutes: 90,
  description: 'Reviewed API schemas',
  revision: 1,
  nodeId: 'review',
}
const workTimeEntryRaw = {
  ...workTimeEntryRow,
  projectId: 'apollo',
  recordId,
  memberId: 'maya',
  workflowId: 'flow',
  workflowConfigRevision: 1,
  createdAt: '2026-12-20T10:00:00Z',
  updatedAt: '2026-12-20T10:00:00Z',
}
const workTimeSummaryRaw = {
  projectId: 'apollo',
  recordId,
  totalMinutes: 150,
  entryCount: 2,
  groups: [
    { memberId: 'maya', totalMinutes: 90, entryCount: 1 },
    { memberId: 'liam', totalMinutes: 60, entryCount: 1 },
  ],
}
// The parts that the app does not know go back as they came.
const configuration = {
  fields: [
    { id: 'goal', key: 'goal', name: 'Goal', kind: 'text', unit: 'x' },
    { ...effortField, key: 'f' },
    {
      id: 'lines',
      key: 'lines',
      name: 'Lines',
      kind: 'compound',
      children: [effortField, choice],
    },
    {
      ...choice,
      key: choice.id,
      options: [
        ...choices,
        { id: 'new', label: 'New', color: 'red', extra: { keep: true } },
      ],
    },
  ],
  types: [
    {
      id: 'story',
      key: 'story',
      name: 'Story',
      fieldBindings: [],
      roleIds: [],
      workflowIds: ['default'],
      workflowSelectionRules,
      defaultWorkflowId: 'default',
      icon: 'book',
    },
  ],
  forms: [
    {
      id: 'story',
      key: 'story',
      name: 'Story',
      typeId: 'story',
      context: 'create',
      fields: [
        { fieldId: choice.id },
        {
          fieldId: 'goal',
          requiredWhen: { fieldId: choice.id, equals: 'new', extra: true },
        },
      ],
    },
  ],
  roles: [],
  relations: [],
  workflows: [
    {
      id: 'default',
      key: 'default',
      name: 'Default',
      initialStatusId: 'open',
      statuses: [
        { id: 'open', name: 'Open', category: 'todo', color: 'brown' },
      ],
      transitions: [],
    },
  ],
}
const navigation = [
  {
    id: 'stories',
    typeId: 'story',
    name: 'Stories',
    hidden: false,
    defaultViewId: 'main',
  },
]
const definitionDraft = { revision: 0, baseProjectRevision: 4, configuration }
const definitionPreview = {
  changes: [{ kind: 'field', id: 'goal', name: 'Goal', action: 'added' }],
  affectedTypes: [
    { typeId: 'story', activeRecordCount: 2, archivedRecordCount: 1 },
  ],
  issues: [{ code: 'option_in_use', location: { name: 'Goal' } }],
  workflowUpgrade: { eligible: 2, needsConfirmation: 1 },
  previewHash: 'hash',
}
const copiedId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
const typePreview = {
  action: 'change',
  previewHash: 'b'.repeat(64),
  targetWorkflowId: 'flow',
  targetStatusId: 'open',
  availableWorkflows: [{ id: 'flow', name: 'Task flow' }],
  availableStatuses: [{ id: 'open', name: 'Open', category: 'todo' }],
  fields: [{ sourceFieldId: 'effort', targetFieldId: 'hours' }],
  missingFieldIds: [],
  droppedLinks: [{ relationId: 'blocks', count: 2 }],
  issues: [],
}
const movedTo = { projectId: 'lunar', recordId: copiedId, title: record.title }
const movedFrom = {
  projectId: 'apollo',
  recordId,
  title: record.title,
  displayCode: record.displayCode,
}
const movePreview = {
  canMove: true,
  previewHash: 'c'.repeat(64),
  targetType: { id: 'task', key: 'task', name: 'Task' },
  mappedFields: typePreview.fields,
  droppedFieldIds: [],
  droppedOptions: [],
  missingFieldIds: [],
  droppedMemberIds: [],
  staysBehind: {
    relationCount: 1,
    workTimeEntryCount: 0,
    hasPlan: false,
    fileCount: 2,
    omittedCommentCount: 3,
  },
  blockers: [],
}
const answers = new Map<string, unknown>([
  ...lifecycleAnswers,
  ...fileAnswers,
  ...sprintAnswers,
  ...metricAnswers,
  ...panoramaAnswers,
  ...accessAnswers,
  ...groupAnswers,
  ...handoverAnswers,
  ...bulkAnswers,
  ...organizationAnswers,
  ...peopleAnswers,
  ...automationAnswers,
  ...channelAnswers,
  ['getMemberSession', session],
  ['renewMemberSession', session],
  [
    'getSignInMethods',
    {
      password: true,
      tenantName: 'Orbit Labs',
      connections: [{ id: connectionId, name: 'Orbit' }],
    },
  ],
  ['listOwnIdentityLinks', { items: [] }],
  [
    'startOwnIdentityLink',
    { url: 'https://login.example/start', expiresAt: session.expiresAt },
  ],
  [
    'listOwnSessions',
    {
      items: [
        {
          id: '932ca053-52bf-4918-aada-f3fe926af36b',
          current: true,
          method: 'password',
          signedInAt: new Date(Date.now() - 60_000).toISOString(),
          expiresAt: session.expiresAt,
        },
        {
          id: sessionId,
          current: false,
          method: 'password',
          signedInAt: new Date(Date.now() - 120_000).toISOString(),
          expiresAt: session.expiresAt,
        },
      ],
    },
  ],
  ['getMemberNotificationPreferences', { ...preferences, revision: 1 }],
  ['updateMemberNotificationPreferences', { ...preferences, revision: 2 }],
  ['inspectPasswordSetup', invitation],
  ['listTenantMembers', { items: [tenantMemberRaw] }],
  ['createTenantMember', tenantMemberRaw],
  [
    'setTenantMemberActive',
    { ...tenantMemberRaw, active: false, status: 'suspended' },
  ],
  ['setTenantMemberRole', { ...tenantMemberRaw, tenantRole: 'admin' }],
  ['setTenantMemberLogin', { ...tenantMemberRaw, login: 'maya.p' }],
  ['issuePasswordSetup', passwordSetupRaw],
  // Fields that the pages do not use are left out.
  ['listSpaces', { items: spaces.map((space) => ({ ...space, revision: 1 })) }],
  ['createSpace', { ...spaces[0], revision: 1 }],
  ['getSpaceSettings', spaceSettings],
  ['updateSpaceSettings', { ...spaceSettings, revision: 2 }],
  ['listSpaceAudit', { items: [spaceAuditEntryRaw], nextCursor: 'next' }],
  [
    'getSpaceAuditEvent',
    {
      ...spaceAuditEntryRaw,
      details: { ...spaceAuditDetails, ignored: 'extra' },
    },
  ],
  ['getSpaceLifecycle', spaceLifecycle],
  ['recycleSpace', recycledSpace],
  ['listSpaceRecycleBin', { items: [recycledSpace], nextCursor: 'next' }],
  ['restoreSpaceFromRecycleBin', { ...spaceLifecycle, revision: 4 }],
  ['listProjects', { items: projects }],
  ['getProjectLifecycle', projectLifecycle],
  ['deleteProject', recycledProject],
  ['listProjectRecycleBin', { items: [recycledProject], nextCursor: 'next' }],
  ['restoreProjectFromRecycleBin', { ...projectLifecycle, revision: 4 }],
  ['createProject', project],
  ['listProjectTemplates', { items: templates }],
  ['listSpaceMembers', { items: people }],
  ['listSpaceMemberCandidates', { items: [candidate] }],
  ['setSpaceMember', people[0]],
  ['querySpaceWorkloadTimeline', workloadPages[0]],
  [
    'listMyWorkTime',
    { ...timeOverview('2026-12-21', '2026-12-22'), items: timeEntries },
  ],
  ['listMyWork', { items: workItems, dueDates, summary: summaryOf(workItems) }],
  [
    'getProjectWorkspace',
    {
      project,
      role: 'editor',
      types,
      modules,
      relations,
      views: [],
      configRevision: 4,
    },
  ],
  [
    'listRecordLinks',
    { items: [linkedItem], configRevision: 1, nextCursor: 'more' },
  ],
  ['createLink', link],
  ['listDevelopmentLinks', { items: [developmentLink] }],
  [
    'listRecordChanges',
    {
      cursor: 'next',
      hasMore: false,
      configRevision: 4,
      items: [{ id: recordId, revision: 'a'.repeat(64) }],
      unavailableIds: [],
    },
  ],
  ['createRecordExport', exportJob],
  ['listRecordExports', { items: [exportJob] }],
  ['getRecordExport', readyExport],
  ['cancelRecordExport', { ...exportJob, status: 'canceled' }],
  ['downloadRecordExport', exportFile],
  ...importAnswers,
  [
    'reportDevelopmentLink',
    { items: [], rejections: [{ recordId, code: 'development_link_limit' }] },
  ],
  ['getRecordNodeFlow', { ...nodeFlow, recordId, status: 'open' }],
  ['actOnRecordNode', { id: 'job', acceptedAt: '2026-12-03T09:00:00Z' }],
  ['getProjectConfiguration', { revision: 4, modules: navigation, types: [] }],
  [
    'publishProjectConfiguration',
    { revision: 5, modules: navigation, types: [] },
  ],
  ['getProjectBusinessLines', businessLines],
  ['getProjectDefinitionDraft', { ...definitionDraft, projectId: 'apollo' }],
  ['saveProjectDefinitionDraft', { ...definitionDraft, revision: 1 }],
  ['restoreProjectDefinitionDraft', { ...definitionDraft, revision: 2 }],
  ['previewProjectDefinitionDraft', { ...definitionPreview, canPublish: true }],
  ['publishProjectDefinitionDraft', { ...configuration, revision: 5 }],
  [
    'listProjectDefinitionReleases',
    {
      items: [
        {
          revision: 3,
          isCurrent: true,
          publishedAt: '2026-12-01T00:00:00Z',
        },
      ],
    },
  ],
  ['compareProjectDefinitionReleases', { changes: [] }],
  [
    'getProjectWorkflowUpgrade',
    { state: 'finished', upgraded: 2, needsConfirmation: 0 },
  ],
  ['getProjectDefinitionRelease', { revision: 3, configuration }],
  ['listProjectMembers', { items: members }],
  ['listSavedViews', { items: [savedView] }],
  ['getSavedView', savedView],
  ['createSavedView', savedView],
  [
    'updateSavedView',
    { ...savedView, name: 'All stories', revision: 'c'.repeat(64) },
  ],
  [
    'queryRecords',
    {
      configRevision: 1,
      items: [
        {
          ...saved,
          typeId: 'story',
          title: record.title,
          displayCode: record.displayCode,
          status: 'open',
          statusName: 'Open',
          statusCategory: 'todo',
          statusColor: 'teal',
          values: record.values,
          assigneeIds: [],
          canEdit: true,
          createdAt: '2026-12-01T09:30:00Z',
          hasNewWorkflowVersion: false,
          childCount: 0,
        },
      ],
      total: 1,
    },
  ],
  [
    'groupRecords',
    {
      configRevision: 1,
      total: 1,
      unreadable: 0,
      groups: [{ key: 'web', count: 1 }],
    },
  ],
  ['listRecordCapabilities', { configRevision: 1, items: [capability] }],
  ['listRecordTransitionTargets', { configRevision: 1, items: [target] }],
  ['previewRecordBatchUpdate', allowed],
  ['applyRecordBatchUpdate', { configRevision: 1, items: [saved] }],
  ['previewRecordBatchTransition', allowed],
  ['applyRecordBatchTransition', { configRevision: 1, items: [saved] }],
  ['listProjectMemberCandidates', { items: [candidate] }],
  ['setProjectMember', members[0]],
  ['getRecord', { ...record, movedTo }],
  ['getRecordDetailForm', recordForm],
  ['updateRecord', record],
  [
    'copyRecord',
    { item: { ...record, id: copiedId }, droppedFieldIds: ['effort'] },
  ],
  ['previewRecordTypeChange', typePreview],
  ['changeRecordType', { ...record, typeId: 'task' }],
  ['previewRecordMove', movePreview],
  ['moveRecord', { ...record, id: copiedId, typeId: 'task', movedFrom }],
  ['listRecordHistory', { items: history, nextCursor: 'next' }],
  ['listRecordComments', { items: answered, nextCursor: 'next' }],
  ['createRecordComment', comments[0]],
  [
    'getCreateRecordForm',
    {
      ...createForms.story,
      crossSpaceFields: [
        { fieldId: 'shot', name: 'Shot', required: true, relation: 'shots' },
      ],
      businessLine,
      workflowSelectionRules,
      defaultWorkflowId: 'default',
      workflows: [{ id: 'default', name: 'Default' }],
    },
  ],
  ['createRecord', record],
  ['updateRecordComment', comments[0]],
  ['deleteRecordComment', undefined],
  ['addRecordCommentReaction', { reactions: [reaction] }],
  ['removeRecordCommentReaction', { reactions: [] }],
  [
    'listMemberNotifications',
    { items: messages, nextCursor: 'next', unreadCount: 3 },
  ],
  ['countUnreadMemberNotifications', { unreadCount: 3 }],
  ['markMemberNotificationRead', messages[0]],
  ['markMemberNotificationsRead', { markedCount: 2 }],
  ['listRecentSearchItems', recentAnswer([recordId])],
  ['workTimeSummary', workTimeSummaryRaw],
  ['listWorkTimeEntries', { items: [workTimeEntryRaw], nextCursor: 'next' }],
  ['createWorkTimeEntry', workTimeEntryRaw],
  ['updateWorkTimeEntry', { ...workTimeEntryRaw, minutes: 120, revision: 2 }],
  [
    'voidWorkTimeEntry',
    {
      ...workTimeEntryRaw,
      revision: 3,
      voidedAt: '2026-12-20T11:00:00Z',
    },
  ],
])
// Answers the way the contract describes the success of each operation.
function serve() {
  const seen: string[] = []
  vi.stubGlobal('fetch', (address: string, init: RequestInit) => {
    const { pathname: path, searchParams } = new URL(address, 'https://a.test')
    const found = [...operations].find(
      ([, item]) =>
        item.path
          .replace('{spaceId}', 'design')
          .replace('{boardId}', boardId)
          .replace('{chartId}', chartId)
          .replace('{installationId}', installationId)
          .replace('{teamId}', teamId)
          .replace('{region}', 'CN')
          .replace('{year}', '2026')
          .replace('{invitationId}', invitationId)
          .replace('{groupId}', groupId)
          .replace('{channelId}', channelId)
          .replace('{ruleId}', ruleId)
          .replace('{presetId}', presetId)
          .replace('{revision}', '4')
          .replace('{projectId}', 'apollo')
          .replace('{requestId}', 'ask1')
          .replace('{viewId}', savedView.id)
          .replace('{recordId}', recordId)
          .replace('{exportId}', exportJob.id)
          .replace('{importId}', importId)
          .replace('{batchId}', batchId)
          .replace('{notificationId}', 'n1')
          .replace('{typeId}', 'story')
          .replace(
            '{memberId}',
            item.path.endsWith('/followers/{memberId}') ? 'me' : 'maya',
          )
          .replace('{connectionId}', connectionId)
          .replace('{sessionId}', sessionId)
          .replace('{definitionRevision}', '3')
          .replace('{commentId}', 'c1')
          .replace(/\{(?:uploadId|attachmentId)\}/, uploadId)
          .replace('{key}', 'heart')
          .replace('{entryId}', workTimeEntryId)
          .replace('{eventId}', 'e1')
          .replace('{nodeId}', 'plan')
          .replace('{relationId}', 'blocks')
          .replace('{sourceId}', recordId)
          .replace('{targetId}', recordId)
          .replace('{linkId}', developmentLink.id) === path &&
        item.method === init.method,
    )
    if (!found) throw Error('Not in the contract: ' + path)
    const [id, { operation, parameters }] = found
    const headers = new Headers(init.headers)
    const request = operation.requestBody
    const definition =
      request && '$ref' in request
        ? requestBodies[request.$ref.replace('#/components/requestBodies/', '')]
        : request
    const form = init.body instanceof FormData
    const schema =
      definition?.content[form ? 'multipart/form-data' : 'application/json']
        ?.schema
    const body: Record<string, unknown> | undefined =
      init.body instanceof FormData
        ? Object.fromEntries(init.body)
        : typeof init.body === 'string'
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined
    const sent = Object.keys(body ?? {})
    const { required, properties } = shapeOf(schema)
    expect(sent, id).toEqual(expect.arrayContaining(required))
    expect(properties, id).toEqual(expect.arrayContaining(sent))
    if (id === 'saveProjectDefinitionDraft')
      expect(body).toStrictEqual(definitionDraft)
    if (id === 'listRecordCapabilities' || id === 'listRecordTransitionTargets')
      expect(body).toStrictEqual({ recordIds: [recordId] })
    if (id === 'previewRecordBatchUpdate' || id === 'applyRecordBatchUpdate')
      expect(body).toStrictEqual({
        expectedConfigRevision: 1,
        items: [{ ...saved, title: 'New', values: { effort: null } }],
        ...(id === 'applyRecordBatchUpdate' && {
          previewHash: allowed.previewHash,
        }),
      })
    // Every change with the cookie of a member needs the token.
    expect(headers.has('X-CSRF-Token'), id).toBe(
      init.method !== 'GET' && operation.security?.length !== 0,
    )
    expect(headers.has('Idempotency-Key'), id).toBe(
      parameters.some((p) => p.name === 'Idempotency-Key'),
    )
    if (id === 'createSpace')
      expect(headers.get('Idempotency-Key')).toBe('space-key')
    if (id === 'applyRecordImport')
      expect(headers.get('Idempotency-Key')).toBe('import-key')
    expect([...searchParams], id).toEqual(
      id === 'downloadRecordImportTemplate'
        ? [
            ['typeId', 'story'],
            ['format', 'csv'],
          ]
        : id === 'listMemberNotifications'
          ? [
              ['limit', '30'],
              ['cursor', 'a+b'],
            ]
          : id === 'listSpaceAudit'
            ? [
                ['limit', '20'],
                ['cursor', 'a+b'],
                ['eventType', 'space.membership_updated'],
                ['actorMemberId', 'maya'],
                ['from', '2026-12-20T00:00:00.000Z'],
                ['to', '2026-12-21T00:00:00.000Z'],
              ]
            : id === 'listSpaceRecycleBin' ||
                id === 'listProjectRecycleBin' ||
                id === 'listWorkTimeEntries'
              ? [
                  ['limit', '20'],
                  ['cursor', 'a+b'],
                ]
              : id === 'deleteProject' || id === 'voidWorkTimeEntry'
                ? [['revision', '2']]
                : id === 'deleteSavedView'
                  ? [['revision', savedView.lifecycleRevision]]
                  : id === 'listProjectDefinitionReleases' ||
                      id === 'getProjectWorkflowUpgrade'
                    ? [['limit', '1']]
                    : id === 'workTimeSummary'
                      ? [['groupBy', 'member']]
                      : id === 'listRecordLinks'
                        ? [
                            ['limit', '50'],
                            ['cursor', 'a+b'],
                          ]
                        : id === 'listRecordComments'
                          ? [
                              ['topLevel', 'true'],
                              ['cursor', 'a+b'],
                            ]
                          : id === 'deleteRecordComment'
                            ? [['revision', '1']]
                            : id === 'listRecordHistory'
                              ? [['cursor', 'a+b']]
                              : id === 'listMyWorkTime'
                                ? [
                                    ['startDate', '2026-12-21'],
                                    ['endDate', '2026-12-22'],
                                    ['limit', '50'],
                                  ]
                                : id === 'listMyWork'
                                  ? [
                                      ['limit', '50'],
                                      ['sort', 'dueDate'],
                                      ['includeCompleted', 'false'],
                                      ['handlingStates', 'frozen'],
                                    ]
                                  : (accessQueries.get(id) ??
                                    groupQueries.get(id) ??
                                    automationRequest(id, body) ??
                                    metricRequest(id, body) ??
                                    panoramaRequest(id, body) ??
                                    organizationRequest(id, body) ??
                                    peopleRequest(id, body) ??
                                    channelRequest(id, body) ??
                                    sprintQueries.get(id) ??
                                    lifecycleRequest(id, init, body)),
    )
    seen.push(id)
    const answer =
      id === 'globalSearch' && typeof body?.query === 'string'
        ? searchAnswer(body.query, true)
        : answers.get(id)
    if (answer instanceof Blob) return Promise.resolve(new Response(answer))
    return Promise.resolve(
      operation.responses['204']
        ? new Response(null, { status: 204 })
        : Response.json(answer, {
            status: operation.responses['201']
              ? 201
              : operation.responses['202']
                ? 202
                : 200,
          }),
    )
  })
  return seen
}

// The calls of every part of the app, with the token of one session.
function createApi() {
  const session = connectSession()
  const { token } = session
  return {
    ...session,
    ...connectDirectory(token),
    ...connectInbox(token),
    ...connectLinks(token),
    ...connectDevelopment(token),
    ...connectChanges(token),
    ...connectExport(token),
    ...connectImport(token),
    ...connectMyWork(token),
    ...connectMyTime(token),
    ...connectNodes(token),
    ...connectConfiguration(token),
    ...connectDefinition(token),
    ...connectMembers(token),
    ...connectPeople(token),
    ...connectPlaces(token),
    ...connectPreferences(token),
    ...connectRecordList(token),
    ...connectSavedViews(token),
    ...connectRecords(token),
    ...connectLifecycle(token),
    ...connectRecycleBin(token),
    ...connectSearch(token),
    ...connectSecurity(token),
    ...connectSettings(token),
    ...connectSpaceAudit(token),
    ...connectUnread(token),
    ...connectWorkTime(token),
    ...connectWorkload(token),
  }
}

it('sends every listed operation as the contract describes it', async () => {
  const seen = serve()
  const api = createApi()
  await api.signIn({ login: 'maya.patel', password: ' a b ' })
  expect(await api.readSession(signal)).toEqual({
    tenantId: 'north',
    memberId: 'maya',
    canChangePassword: true,
    name: 'Maya Patel',
    login: 'maya.patel',
    tenantAdmin: false,
  })
  expect(await api.renewSession(signal)).toEqual({
    tenantId: 'north',
    memberId: 'maya',
    canChangePassword: true,
    name: 'Maya Patel',
    login: 'maya.patel',
    tenantAdmin: false,
  })
  expect(await api.getSignInMethods(signal)).toEqual(
    answers.get('getSignInMethods'),
  )
  expect(await api.listOwnIdentityLinks(signal)).toEqual([])
  expect(await api.startOwnIdentityLink({ connectionId })).toEqual(
    answers.get('startOwnIdentityLink'),
  )
  await api.removeOwnIdentityLink(connectionId)
  expect(await api.listOwnSessions(signal)).toMatchObject([
    { current: true },
    { id: sessionId, current: false },
  ])
  await api.endOwnSession(sessionId)
  await api.endOtherOwnSessions()
  expect(await api.readPreferences(signal)).toEqual({
    ...preferences,
    revision: 1,
  })
  expect(
    await api.updatePreferences({ ...preferences, expectedRevision: 1 }),
  ).toEqual({ ...preferences, revision: 2 })
  expect(await api.inspectInvitation({ token: 'secret' }, signal)).toEqual(
    invitation,
  )
  await api.setPassword({ token: 'secret', password: 'correct horse' })
  await api.changePassword({
    currentPassword: 'correct horse',
    newPassword: 'battery staple',
  })
  expect(await api.listTenantMembers(signal)).toEqual([tenantMemberRow])
  expect(
    await api.createTenantMember({
      kind: 'human',
      name: 'Maya Patel',
      login: 'maya.patel',
    }),
  ).toEqual(tenantMemberRow)
  expect(await api.setTenantMemberActive('maya', { active: false })).toEqual({
    ...tenantMemberRow,
    active: false,
    status: 'suspended',
  })
  expect(await api.setTenantMemberRole('maya', { role: 'admin' })).toEqual({
    ...tenantMemberRow,
    tenantRole: 'admin',
  })
  expect(await api.setTenantMemberLogin('maya', { login: 'maya.p' })).toEqual({
    ...tenantMemberRow,
    login: 'maya.p',
  })
  expect(await api.issuePasswordSetup('maya')).toEqual({
    url: passwordSetupRaw.url,
    expiresAt: passwordSetupRaw.expiresAt,
  })
  expect(await api.listSpaces(signal)).toEqual(spaces)
  expect(await api.createSpace('space-key', { name: 'Design' })).toEqual(
    spaces[0],
  )
  expect(await api.readSpaceSettings('design', signal)).toEqual(spaceSettings)
  expect(
    await api.listSpaceAudit(
      'design',
      {
        cursor: 'a+b',
        eventType: 'space.membership_updated',
        actorMemberId: 'maya',
        from: '2026-12-20T00:00:00.000Z',
        to: '2026-12-21T00:00:00.000Z',
      },
      signal,
    ),
  ).toEqual({ items: [spaceAuditEntry], nextCursor: 'next' })
  expect(
    await api.getSpaceAuditEvent({ spaceId: 'design', eventId: 'e1' }, signal),
  ).toEqual({ ...spaceAuditEntry, details: spaceAuditDetails })
  expect(
    await api.changeSpaceSettings('design', {
      name: 'Design',
      iconKey: 'shapes',
      baseTimeZone: 'UTC',
      showLateNodes: false,
      expectedRevision: 1,
    }),
  ).toEqual({ ...spaceSettings, revision: 2 })
  expect(await api.readSpaceLifecycle('design', signal)).toEqual(spaceLifecycle)
  expect(
    await api.recycleSpace('design', { revision: 2, confirmName: 'Design' }),
  ).toEqual(recycledSpace)
  expect(
    await api.listSpaceRecycleBin({ limit: 20, cursor: 'a+b' }, signal),
  ).toEqual({ items: [recycledSpace], nextCursor: 'next' })
  expect(
    await api.restoreSpaceFromRecycleBin('design', { revision: 3 }),
  ).toEqual({ ...spaceLifecycle, revision: 4 })
  expect(await api.listProjects(signal)).toEqual(projects)
  expect(await api.readProjectLifecycle('apollo', signal)).toEqual(
    projectLifecycle,
  )
  expect(await api.deleteProject('apollo', 2)).toEqual(recycledProject)
  expect(
    await api.listProjectRecycleBin({ limit: 20, cursor: 'a+b' }, signal),
  ).toEqual({ items: [recycledProject], nextCursor: 'next' })
  expect(
    await api.restoreProjectFromRecycleBin('apollo', { revision: 3 }),
  ).toEqual({ ...projectLifecycle, revision: 4 })
  expect(await api.listProjectTemplates(signal)).toEqual(templates)
  expect(
    await api.createProject('project-key', {
      name: 'Apollo',
      spaceId: 'design',
      templateId: 'content',
      templateRevision: 1,
      includeSampleData: true,
    }),
  ).toEqual(project)
  expect(await api.listSpaceMembers('design', signal)).toEqual(people)
  expect(await api.listSpaceCandidates('design', signal)).toEqual([candidate])
  const inSpace = { spaceId: 'design', memberId: 'maya' }
  expect(await api.setSpaceMember(inSpace, { role: 'admin' })).toEqual(
    people[0],
  )
  await api.removeSpaceMember(inSpace)
  const work = await api.queryWorkload(
    'design',
    {
      scope: 'team',
      memberIds: ['maya'],
      dateRange: { startDate: '2026-12-01', endDate: '2026-12-31' },
      search: 'plan',
      includeUnscheduled: true,
      onlyScheduledMembers: false,
      memberSort: 'allocated_minutes_desc',
      limit: 200,
      cursor: 'next',
    },
    signal,
  )
  expect(work).toMatchObject({
    members: [{ memberId: 'maya', allocatedMinutes: '1230' }],
    items: [{ recordId }, {}, { segments: [] }],
    nextCursor: 'second',
  })
  await callSprints(api.token, signal)
  await callMetricBoards(api.token, signal)
  await callAccess(api.token, signal)
  await callGroups(api.token, signal)
  await callHandover(api.token, signal)
  await callBulk(api.token, signal)
  await callAutomation(api.token, signal)
  await callPanoramas(api.token, signal)
  await callOrganization(api.token, signal)
  await callPeopleSettings(api.token, signal)
  await callChannels(api.token, signal)
  const time = await api.listMyWorkTime(
    { startDate: '2026-12-21', endDate: '2026-12-22' },
    signal,
  )
  expect(time).toMatchObject({
    totalActualMinutes: 810,
    totalAvailableMinutes: 960,
  })
  expect(time.items).toHaveLength(timeEntries.length)
  const mine = await api.listMyWork(
    { sort: 'dueDate', includeCompleted: false, handlingStates: ['frozen'] },
    signal,
  )
  expect(mine.dueDates).toEqual(dueDates)
  expect(mine.summary).toEqual(summaryOf(workItems))
  expect(mine.items).toMatchObject(
    workItems.map(({ record: { id }, reasons }) => ({
      record: { id },
      reasons,
    })),
  )
  expect(await api.readWorkspace('apollo', signal)).toEqual({
    project,
    configRevision: 4,
    role: 'editor',
    types,
    modules,
    relations,
  })
  const place = { projectId: 'apollo', recordId }
  await exerciseLifecycle(api, signal)
  expect(await api.listLinks(place, 'a+b', signal)).toEqual({
    items: [linkedItem],
    nextCursor: 'more',
  })
  await api.createLink('apollo', link)
  await api.deleteLink('apollo', link)
  const { recordId: _, createdAt: __, ...shownLink } = developmentLink
  expect(await api.listDevelopmentLinks(place, signal)).toEqual([shownLink])
  const { url, title } = developmentLink
  expect(
    await api.addDevelopmentLink(place, { kind: 'branch', url, title }),
  ).toBe('development_link_limit')
  await api.removeDevelopmentLink(place, developmentLink.id)
  expect(
    await api.listRecordChanges(
      'apollo',
      { cursor: 'last', recordIds: [recordId] },
      signal,
    ),
  ).toMatchObject({ cursor: 'next', hasMore: false })
  expect(
    await api.createRecordExport('apollo', {
      query: { typeIds: ['story'], search: 'plan' },
      columns: ['__title', '__code'],
      importable: true,
      format: 'xlsx',
    }),
  ).toEqual(exportJob)
  expect(await api.listRecordExports('apollo', signal)).toEqual([exportJob])
  expect(await api.getRecordExport('apollo', exportJob.id, signal)).toEqual(
    readyExport,
  )
  expect(await api.downloadRecordExport('apollo', exportJob.id)).toEqual(
    exportFile,
  )
  expect(await api.cancelRecordExport('apollo', exportJob.id)).toEqual({
    ...exportJob,
    status: 'canceled',
  })
  expect(await api.readNodeFlow(place, signal)).toEqual(nodeFlow)
  await api.actOnNode({ ...place, nodeId: 'plan' }, 'key-of-the-action', {
    action: 'return',
    revision: '1'.repeat(64),
    attempt: 1,
    targetNodeId: 'plan',
    reason: 'Wrong file',
  })
  expect(await api.listMembers('apollo', signal)).toEqual(members)
  expect(await api.listProjectCandidates('apollo', signal)).toEqual([candidate])
  const inProject = { projectId: 'apollo', memberId: 'maya' }
  expect(await api.setProjectMember(inProject, { role: 'editor' })).toEqual(
    members[0],
  )
  expect(await api.createSavedView('apollo', viewInput)).toEqual(savedView)
  expect(await api.listSavedViews('apollo', signal)).toEqual([savedView])
  expect(await api.getSavedView('apollo', savedView.id, signal)).toEqual(
    savedView,
  )
  const updated = await api.updateSavedView('apollo', savedView.id, {
    ...viewInput,
    name: 'All stories',
    revision: savedView.revision,
  })
  expect(updated).toEqual({
    ...savedView,
    name: 'All stories',
    revision: 'c'.repeat(64),
  })
  await api.deleteSavedView('apollo', savedView.id, savedView.lifecycleRevision)
  const list = await api.queryRecords(
    'apollo',
    {
      typeIds: ['story'],
      search: 'plan',
      filter: {
        any: [
          { fieldId: 'area', operator: 'any_of', value: ['web'] },
          { all: [{ fieldId: 'goal', operator: 'is_empty' }] },
        ],
      },
      fieldSorts: [{ property: 'title', direction: 'asc' }],
      offset: 0,
      limit: 100,
      includeTotal: true,
    },
    signal,
  )
  expect(list).toMatchObject({
    items: [
      {
        id: recordId,
        canEdit: true,
        statusName: 'Open',
        statusCategory: 'todo',
        statusColor: 'teal',
      },
    ],
    total: 1,
  })
  expect(
    await api.groupRecords(
      'apollo',
      {
        query: { typeIds: ['story'] },
        groupBy: { fieldId: 'area' },
      },
      signal,
    ),
  ).toEqual({
    configRevision: 1,
    total: 1,
    unreadable: 0,
    groups: [{ key: 'web', count: 1 }],
  })
  await expect(
    api.rankRecords('apollo', {
      recordIds: [recordId],
      placement: { beforeId: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91' },
    }),
  ).resolves.toBeUndefined()
  expect(
    await api.listRecordCapabilities('apollo', [recordId], signal),
  ).toEqual({
    configRevision: 1,
    items: [capability],
  })
  expect(
    await api.listRecordTransitionTargets('apollo', [recordId], signal),
  ).toEqual({
    configRevision: 1,
    items: [target],
  })
  await api.removeProjectMember(inProject)
  expect(await api.readRecord(place, signal)).toMatchObject({
    title: record.title,
    values: record.values,
    movedTo,
  })
  const form = await api.readRecordForm(place, signal)
  expect(form.recordRevision).toBe(record.revision)
  expect(form.fields.map(({ id }) => id)).toEqual(
    recordForm.fields.map(({ id }) => id),
  )
  expect(form.fields.find(({ id }) => id === 'area')?.options).toEqual([
    { id: 'web', label: 'Web', color: 'purple' },
    { id: 'app', label: 'App', color: 'teal', disabled: false },
  ])
  const { revision } = record
  await api.changeRecord(place, { revision, values: { effort: null } })
  expect(
    await api.copyRecord(place, 'copy-key', {
      title: 'Plan',
      includeSubtasks: true,
    }),
  ).toMatchObject({
    item: { id: copiedId },
    droppedFieldIds: ['effort'],
  })
  const change = {
    expectedRevision: revision,
    targetTypeId: 'task',
    fieldMappings: [{ sourceFieldId: 'effort', targetFieldId: 'hours' }],
    values: { area: 'web' },
  }
  expect(await api.previewRecordTypeChange(place, change, signal)).toEqual(
    typePreview,
  )
  expect(
    await api.changeRecordType(place, {
      ...change,
      previewHash: typePreview.previewHash,
    }),
  ).toMatchObject({ id: recordId, typeId: 'task' })
  const move = {
    targetProjectId: movedTo.projectId,
    typeId: 'task',
    fieldMapping: change.fieldMappings,
    optionMapping: [
      { sourceFieldId: 'area', sourceOptionId: 'web', targetOptionId: 'site' },
    ],
    includeComments: true,
  }
  expect(await api.previewRecordMove(place, move, signal)).toEqual(movePreview)
  expect(
    await api.moveRecord(place, 'move-key', {
      ...move,
      revision,
      previewHash: movePreview.previewHash,
    }),
  ).toMatchObject({ id: movedTo.recordId, movedFrom })
  const batch = { expectedConfigRevision: 1 }
  expect(
    await api.changeRecords('apollo', 'key', {
      ...batch,
      items: [{ ...saved, title: 'New', values: { effort: null } }],
    }),
  ).toEqual({ changed: [saved] })
  expect(
    await api.moveRecords('apollo', 'key', {
      ...batch,
      items: [{ ...saved, status: 'doing' }],
    }),
  ).toEqual({ changed: [saved] })
  expect(await api.listHistory(place, 'a+b', signal)).toMatchObject({
    items: history.map(({ id }) => ({ id })),
    nextCursor: 'next',
  })
  expect(await api.listComments(place, undefined, 'a+b', signal)).toEqual({
    items: answered,
    nextCursor: 'next',
  })
  await api.addComment(place, 'key', { body: 'Hello' })
  await api.correctComment(
    { ...place, commentId: 'c1' },
    { body: 'Hello', revision: 1 },
  )
  await api.deleteComment({ ...place, commentId: 'c1' }, 1)
  const heart = { ...place, commentId: 'c1', key: 'heart' } as const
  expect(await api.addReaction(heart)).toEqual([reaction])
  expect(await api.removeReaction(heart)).toEqual([])
  expect(
    await api.workTimeSummary(place, { groupBy: 'member' }, signal),
  ).toEqual({
    totalMinutes: 150,
    entryCount: 2,
    groups: [
      { memberId: 'maya', totalMinutes: 90, entryCount: 1 },
      { memberId: 'liam', totalMinutes: 60, entryCount: 1 },
    ],
  })
  expect(
    await api.listWorkTimeEntries(place, { limit: 20, cursor: 'a+b' }, signal),
  ).toEqual({ items: [workTimeEntryRow], nextCursor: 'next' })
  expect(
    await api.createWorkTimeEntry(place, 'time-key', {
      workDate: '2026-12-20',
      minutes: 90,
      description: 'Reviewed API schemas',
      nodeId: 'review',
    }),
  ).toEqual(workTimeEntryRow)
  expect(
    await api.updateWorkTimeEntry(
      { ...place, entryId: workTimeEntryId },
      {
        revision: 1,
        workDate: '2026-12-20',
        minutes: 120,
        description: 'Reviewed API schemas',
      },
    ),
  ).toEqual({ ...workTimeEntryRow, minutes: 120, revision: 2 })
  expect(
    await api.voidWorkTimeEntry({ ...place, entryId: workTimeEntryId }, 2),
  ).toEqual({ ...workTimeEntryRow, revision: 3 })
  const inbox = await api.listNotifications(
    { cursor: 'a+b', unreadOnly: false },
    signal,
  )
  // Every kind of message, with what the page shows of it.
  expect(inbox).toMatchObject({
    items: messages.map(({ id, kind }) => ({ id, kind })),
    nextCursor: 'next',
    unreadCount: 3,
  })
  expect(await api.countUnread(signal)).toBe(3)
  await api.markRead('n1', { mergeCount: 1 })
  expect(await api.markAllRead({ items: [{ id: 'n1', mergeCount: 1 }] })).toBe(
    2,
  )
  const question = {
    query: 'plan',
    categories: ['work_items' as const, 'projects' as const],
    includeCompleted: true,
    limit: 10,
  }
  expect(await api.search(question, signal)).toMatchObject([
    {
      category: 'work_items',
      items: [
        {
          id: recordId,
          displayCode: record.displayCode,
          snippet: { text: record.title, highlights: [{ start: 11, end: 15 }] },
        },
        { statusCategory: 'done' },
        { matchedScopes: ['description'] },
      ],
      nextCursor: 'next',
    },
    { category: 'projects', items: [] },
  ])
  expect(
    await api.search({ ...question, query: 'STORY-42' }, signal),
  ).toMatchObject([
    {
      items: [
        {
          id: recordId,
          displayCode: 'STORY-42',
          matchedScopes: ['title'],
          snippet: { text: record.title, highlights: [] },
        },
      ],
    },
    { items: [] },
  ])
  expect(await api.listRecent(signal)).toMatchObject([
    { id: recordId, displayCode: 'STORY-42' },
  ])
  await api.recordVisit({
    kind: 'work_item',
    projectId: 'apollo',
    id: recordId,
  })
  const empty = await api.readCreateForm(
    { projectId: 'apollo', typeId: 'story' },
    signal,
  )
  expect(empty.fields.find(({ id }) => id === 'area')?.options).toEqual([
    { id: 'web', label: 'Web', color: 'purple' },
    { id: 'api', label: 'API' },
  ])
  expect(empty).toMatchObject({
    configRevision: 7,
    conditionValues: { urgent: false },
    crossSpaceFields: [{ name: 'Shot', required: true }],
    businessLine,
    workflowSelectionRules,
    fields: createForms.story.fields.map(({ id }) => ({ id })),
  })
  await api.createRecord('apollo', 'key', {
    typeId: 'story',
    expectedConfigRevision: 7,
    title: 'Plan the launch',
    values: { effort: null },
    assigneeIds: ['liam'],
    // One of the days is enough.
    schedule: { startDate: '2027-03-05' },
  })
  expect(await api.readProjectRevision('apollo', signal)).toBe(4)
  expect(await api.readBusinessLines('apollo', signal)).toStrictEqual(
    businessLines,
  )
  const draft = await api.readDraft('apollo', signal)
  expect(draft).toStrictEqual(definitionDraft)
  expect(await api.readCurrentRelease('apollo', signal)).toEqual({
    revision: 3,
    configuration,
  })
  expect(await api.saveDraft('apollo', draft)).toEqual({
    ...definitionDraft,
    revision: 1,
  })
  expect(await api.readModules('apollo', signal)).toEqual({
    revision: 4,
    modules: navigation,
  })
  expect(
    await api.saveModules('apollo', { revision: 4, modules: navigation }),
  ).toEqual({
    revision: 5,
    modules: navigation,
  })
  const revisions = { revision: 1, baseProjectRevision: 4 }
  expect(
    await api.compareReleases(
      'apollo',
      { fromRevision: 2, toRevision: 3 },
      signal,
    ),
  ).toEqual([])
  expect(await api.readWorkflowUpgrade('apollo', 3, signal)).toEqual({
    state: 'finished',
    upgraded: 2,
    needsConfirmation: 0,
  })
  expect(await api.restoreDraft('apollo', 3, revisions)).toEqual({
    ...definitionDraft,
    revision: 2,
  })
  expect(
    await api.previewDraft('apollo', {
      ...revisions,
      autoUpgradeUnfinished: true,
    }),
  ).toEqual(definitionPreview)
  expect(
    await api.publishDraft('apollo', {
      ...revisions,
      previewHash: 'hash',
      autoUpgradeUnfinished: true,
    }),
  ).toEqual({ revision: 5 })
  await callFiles(connectFiles(api.token), signal)
  await callImports(api, signal)
  await api.signOut()
  expect([...new Set(seen)].sort()).toEqual([...operations.keys()].sort())
})

it('reads disabled agents with their effective role and rejects incomplete memberships', async () => {
  const api = connectPeople(() => 'csrf')
  const agent = {
    id: 'review',
    name: 'Review',
    role: 'admin',
    kind: 'agent',
    disabled: true,
  }
  const reply = (member: object) => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ items: [member] })),
    )
  }
  reply({
    ...agent,
    directRole: 'member',
    departments: [{ id: 'art', name: 'Art', role: 'admin' }],
  })
  expect(await api.listSpaceMembers('design', signal)).toEqual([agent])
  expect(await api.listMembers('apollo', signal)).toEqual([agent])
  const service = { ...agent, kind: 'service' }
  reply(service)
  expect(await api.listSpaceMembers('design', signal)).toEqual([service])
  expect(await api.listMembers('apollo', signal)).toEqual([service])
  for (const invalid of [
    { kind: undefined },
    { kind: '' },
    { disabled: undefined },
    { disabled: 'true' },
    { role: 'other' },
  ]) {
    reply({ ...agent, ...invalid })
    await expect(api.listSpaceMembers('design', signal)).rejects.toThrow()
    await expect(api.listMembers('apollo', signal)).rejects.toThrow()
  }
})

it('keeps spaces and modules available when their decorative icons are new', async () => {
  const api = connectPlaces(() => 'csrf')
  const space = { ...spaces[0], iconKey: 'planet' }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ items: [space] })),
  )
  expect(await api.listSpaces(signal)).toEqual([space])
  const entry = { id: 'idea', typeId: 'idea', name: 'Ideas' }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({
        project,
        role: 'viewer',
        types,
        modules: [...modules, { ...entry, icon: 'bulb' }],
        relations,
      }),
    ),
  )
  const workspace = await api.readWorkspace('apollo', signal)
  expect(workspace.modules).toEqual([...modules, entry])
})

it('reads new candidate kinds without assuming a membership role', async () => {
  const person = { id: 'helper', name: 'Helper', kind: 'assistant' }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ items: [person] })),
  )
  const api = connectMembers(() => 'csrf')
  expect(await api.listSpaceCandidates('design', signal)).toEqual([person])
  expect(await api.listProjectCandidates('apollo', signal)).toEqual([person])
})

it('queries the whole space without a list and reads new workload classifications', async () => {
  const page = workloadPages[0]
  const item = {
    ...page?.items[0],
    kind: 'milestone',
    scheduleStatus: 'paused',
  }
  const question = {
    scope: 'team',
    dateRange: { startDate: '2026-12-01', endDate: '2026-12-31' },
    includeUnscheduled: true,
    onlyScheduledMembers: false,
    limit: 200,
  } as const
  const fetch = vi.fn((_url: string, init: RequestInit) => {
    if (typeof init.body !== 'string') throw Error('Missing workload query')
    expect(JSON.parse(init.body)).toEqual(question)
    return Promise.resolve(Response.json({ ...page, items: [item] }))
  })
  vi.stubGlobal('fetch', fetch)
  const api = connectWorkload(() => 'csrf')
  expect(
    (await api.queryWorkload('design', question, signal)).items,
  ).toMatchObject([{ kind: item.kind, scheduleStatus: item.scheduleStatus }])
  for (const memberIds of [
    [],
    Array.from({ length: 101 }, (_, i) => String(i)),
  ]) {
    await expect(
      api.queryWorkload('design', { ...question, memberIds }, signal),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('retains new change kinds and actions in comparisons and publish previews', async () => {
  const api = connectDefinition(() => 'csrf')
  const changes = [
    { kind: 'calendar', id: 'time', name: 'Planning', action: 'reordered' },
  ]
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ ...definitionPreview, changes })),
  )
  expect(
    await api.compareReleases(
      'apollo',
      { fromRevision: 2, toRevision: 3 },
      signal,
    ),
  ).toEqual(changes)
  expect(
    (
      await api.previewDraft('apollo', {
        revision: 1,
        baseProjectRevision: 4,
        autoUpgradeUnfinished: false,
      })
    ).changes,
  ).toEqual(changes)
})

it('keeps history and audit pages readable for new display-only actors', async () => {
  const actor = { id: 'clock', name: 'Timer', kind: 'scheduler' }
  const event = {
    ...spaceAuditEntry,
    type: 'work_item.frozen',
    actor,
    data: {},
  }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ items: [event] })),
  )
  const log = await connectSpaceAudit(() => 'csrf').listSpaceAudit(
    'design',
    {},
    signal,
  )
  expect(log.items).toMatchObject([
    {
      actor: { name: actor.name, kind: actor.kind },
      resource: spaceAuditEntry.resource,
    },
  ])
  const changes = await connectRecords(() => 'csrf').listHistory(
    { projectId: 'apollo', recordId },
    undefined,
    signal,
  )
  expect(changes.items).toMatchObject([{ actor, type: event.type }])
})

it('reads the counts for a new workflow upgrade state', async () => {
  const api = connectDefinition(() => 'csrf')
  const summary = {
    revision: 3,
    publishedAt: '2026-12-01T09:30:00Z',
    isCurrent: true,
    workflowUpgradeState: 'paused',
  }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ items: [summary] })),
  )
  expect(await api.listReleases('apollo', 1, undefined, signal)).toEqual({
    items: [summary],
  })
  const detail = { state: 'paused', upgraded: 2, needsConfirmation: 1 }
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(detail)))
  expect(await api.readWorkflowUpgrade('apollo', 3, signal)).toEqual(detail)
})

it('checks option metadata even when a field has settings added elsewhere', async () => {
  const api = connectDefinition(() => 'csrf')
  for (const invalid of [
    { color: 42 },
    { color: 'mint' },
    { color: '' },
    { disabled: 'false' },
    { parentId: '../area' },
  ]) {
    const field = {
      ...choice,
      key: choice.id,
      options: [{ id: 'web', label: 'Web', ...invalid }],
    }
    const body = {
      ...definitionDraft,
      configuration: { ...configuration, fields: [field] },
    }
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(body)))
    await expect(api.readDraft('apollo', signal)).rejects.toThrow()
    await expect(api.saveDraft('apollo', body)).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  }
})

it('checks review comparisons and keeps settings made elsewhere', async () => {
  const api = connectDefinition(() => 'csrf')
  const draftWith = (rules: readonly object[]) => ({
    ...definitionDraft,
    configuration: {
      ...configuration,
      workflows: configuration.workflows.map((workflow) => ({
        ...workflow,
        nodeFlow: {
          startNodeId: 'check',
          inProgressStatusId: '',
          completedStatusId: '',
          nodes: [
            {
              id: 'check',
              name: 'Check',
              completion: 'all',
              conclusion: {
                options: [
                  { id: 'yes', name: 'Yes', outcome: 'passed' },
                  { id: 'no', name: 'No', outcome: 'failed' },
                ],
                overall: 'rule',
                rules,
                fallbackOptionId: 'yes',
              },
            },
          ],
          edges: [],
        },
      })),
    },
  })
  const rule = { optionId: 'no', whenOptionIds: ['no'] }
  const draft = draftWith([
    { ...rule, comparison: 'veto', extra: { keep: true } },
    { ...rule, comparison: 'unanimous', quorum: 'unknown' },
    { ...rule, comparison: 'more_than', percent: 0 },
    {
      ...rule,
      comparison: 'at_least',
      percent: 100,
      source: 'elements',
      whenOptionIds: ['failed'],
      requiredElementsOnly: null,
    },
  ])
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(draft)))
  const read = await api.readDraft('apollo', signal)
  expect(read).toStrictEqual(draft)
  expect(await api.saveDraft('apollo', read)).toStrictEqual(draft)
  for (const invalid of [
    {},
    { comparison: 'unknown' },
    { comparison: 'unanimous', percent: 0 },
    { comparison: 'at_least' },
    { comparison: 'at_least', percent: 1.5 },
    { comparison: 'more_than', percent: 100 },
  ]) {
    await expect(
      api.saveDraft('apollo', draftWith([{ ...rule, ...invalid }])),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
})

it('reads an empty navigation and treats an omitted hidden flag as visible', async () => {
  const api = createApi()
  const empty = { revision: 1, types: [], relations: [] }
  const story = { id: 'stories', typeId: 'story', name: 'Stories' }
  const hidden = { ...story, id: 'private', hidden: true }
  const read = (answer: object) => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(answer)))
    return api.readModules('apollo', signal)
  }
  expect(await read(empty)).toEqual({ revision: 1, modules: [] })
  expect(await read({ ...empty, modules: [story, hidden] })).toEqual({
    revision: 1,
    modules: [{ ...story, hidden: false }, hidden],
  })
  await expect(read({ ...empty, modules: null })).rejects.toThrow()
  for (const invalid of [{ hidden: 'false' }, { defaultViewId: 1 }]) {
    await expect(
      read({ ...empty, modules: [{ ...story, ...invalid }] }),
    ).rejects.toThrow()
  }
})

it('requires a key before sending a space creation', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const api = connectPlaces(() => 'csrf')
  await expect(api.createSpace('', { name: 'Design' })).rejects.toThrow(
    'TRANSPORT_KEY',
  )
  expect(send).not.toHaveBeenCalled()
})

it('keeps a session without an account login distinct from a named one', async () => {
  const api = connectSession()
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({
        ...session,
        login: undefined,
        canChangePassword: undefined,
      }),
    ),
  )
  expect(await api.readSession(signal)).toStrictEqual({
    tenantId: 'north',
    memberId: 'maya',
    name: 'Maya Patel',
    tenantAdmin: false,
  })
})

it('forgets the token of a session that ended', async () => {
  serve()
  const api = createApi()
  await api.readSession(signal)
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({ code: 'unauthenticated', message: '' }, { status: 401 }),
    ),
  )
  expect(await api.readSession(signal)).toBeNull()
  await expect(api.signOut()).rejects.toThrow('TRANSPORT_CSRF')
})

it('keeps the token of the newest reading', async () => {
  const answers: ((value: Response) => void)[] = []
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((resolve) => {
        answers.push(resolve)
      }),
  )
  const api = createApi()
  const older = new AbortController()
  const replaced = api.readSession(older.signal)
  older.abort()
  const current = api.readSession(signal)
  answers.at(1)?.(Response.json(session))
  expect(await current).toMatchObject({ memberId: 'maya' })
  answers.at(0)?.(Response.json({ ...session, csrfToken: 'older' }))
  await expect(replaced).rejects.toThrow()
  serve()
  await api.signOut()
  await expect(api.signOut()).rejects.toThrow('TRANSPORT_CSRF')
})

it('requires a hash only for an actionable type preview and closes the commit input', async () => {
  const api = connectRecords(() => 'csrf')
  const place = { projectId: 'apollo', recordId }
  const input = { targetTypeId: 'task', expectedRevision: record.revision }
  for (const answer of [
    { ...typePreview, action: 'blocked' },
    { ...typePreview, previewHash: undefined },
    { ...typePreview, previewHash: 'bad' },
    { ...typePreview, droppedLinks: [{ relationId: 'blocks', count: 0 }] },
    {
      ...typePreview,
      availableStatuses: [{ ...typePreview.availableStatuses[0], extra: true }],
    },
  ]) {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(answer)))
    await expect(
      api.previewRecordTypeChange(place, input, signal),
    ).rejects.toThrow()
  }
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const commit = {
    ...input,
    previewHash: typePreview.previewHash,
    fieldMappings: [
      { sourceFieldId: 'effort', targetFieldId: 'hours', unexpected: true },
    ],
  }
  await expect(api.changeRecordType(place, commit)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  expect(send).not.toHaveBeenCalled()
})

it('checks move references, preview counts and the closed mapping input', async () => {
  const api = connectRecords(() => 'csrf')
  const place = { projectId: 'apollo', recordId }
  const input = { targetProjectId: movedTo.projectId, includeComments: false }
  for (const answer of [
    { ...movePreview, previewHash: undefined },
    {
      ...movePreview,
      staysBehind: { ...movePreview.staysBehind, fileCount: -1 },
    },
    {
      ...movePreview,
      droppedOptions: [{ sourceFieldId: 'area', sourceOptionId: 'web' }],
    },
  ]) {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(answer)))
    await expect(api.previewRecordMove(place, input, signal)).rejects.toThrow()
  }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({
        ...record,
        movedTo: { ...movedTo, recordId: 'bad' },
      }),
    ),
  )
  await expect(api.readRecord(place, signal)).rejects.toThrow()
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const commit = {
    ...input,
    previewHash: movePreview.previewHash,
    revision: record.revision,
    optionMapping: [
      {
        sourceFieldId: 'area',
        sourceOptionId: 'web',
        targetOptionId: 'site',
        extra: true,
      },
    ],
  }
  await expect(api.moveRecord(place, 'move-key', commit)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  expect(send).not.toHaveBeenCalled()
})

it('refuses an answer that is not a session', async () => {
  const api = createApi()
  for (const value of [
    { ...session, login: null },
    { ...session, renewableUntil: undefined },
    { ...session, renewableUntil: 'later' },
    { ...session, memberId: '../x' },
    { ...session, csrfToken: ' ' },
    { tenantId: 'a' },
  ]) {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(value)))
    await expect(api.readSession(signal)).rejects.toThrow()
  }
})

it('puts only an identifier into a path', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const api = createApi()
  for (const id of ['', '..', 'a/b', 'a?b', '%2e%2e'])
    await expect(api.readWorkspace(id, signal), id).rejects.toThrow(
      'TRANSPORT_PATH',
    )
  expect(send).not.toHaveBeenCalled()
})

it('reads workTimeTracking and teamWorkTime presence from workspace types', async () => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({
        project,
        role: 'editor',
        types: [
          {
            id: 'story',
            name: 'Story',
            isTask: false,
            workTimeTracking: 'work_item',
            fields: [],
            actionPolicy: { teamWorkTime: { projectEditors: true } },
          },
          {
            id: 'task',
            name: 'Task',
            isTask: true,
            workTimeTracking: 'disabled',
            fields: [],
            actionPolicy: { edit: { projectEditors: true } },
          },
        ],
        modules,
        relations,
      }),
    ),
  )
  const api = createApi()
  expect(await api.readWorkspace('apollo', signal)).toEqual({
    project,
    role: 'editor',
    types: [
      {
        id: 'story',
        name: 'Story',
        isTask: false,
        workTimeTracking: 'work_item',
        fields: [],
        teamWorkTime: true,
      },
      {
        id: 'task',
        name: 'Task',
        isTask: true,
        workTimeTracking: 'disabled',
        fields: [],
      },
    ],
    modules,
    relations,
  })
})
