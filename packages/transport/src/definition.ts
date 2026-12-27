import * as z from 'zod/mini'
import { businessLineReader } from './business-lines'
import {
  acceptsFormat,
  childrenOf,
  fieldKind,
  numberFormat,
  option,
  resultKind,
  statusColor,
  type FieldOption,
  type FormField,
} from './fields'
import { completionTips, selectionRules } from './workflow-settings'
import { terminationReasons } from './termination-reasons'
import { actionPolicy, groupIds, visibilityRules } from './permission-rules'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  positiveRevision,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const name = z.string().check(z.minLength(1), z.maxLength(120))
// The configuration goes back as a whole. These schemas name what the app reads or changes.
// The rest of each object stays in it and goes back as it came.
const field: z.ZodMiniType<
  Pick<Schemas['ProjectField'], 'id' | 'key' | 'name' | 'kind' | 'helpText'> &
    Pick<FormField, 'children' | 'formula' | 'numberFormat'> & {
      options?: FieldOption[]
    }
> = z
  .looseObject({
    id,
    key: id,
    name,
    kind: fieldKind,
    numberFormat,
    children: childrenOf(true),
    formula: z.exactOptional(z.looseObject({ resultKind })),
    helpText: z.exactOptional(z.string().check(z.maxLength(500))),
    options: z.exactOptional(
      z.array(z.looseObject(option)).check(z.maxLength(100)),
    ),
  })
  .check(
    z.refine(
      (field) =>
        acceptsFormat(field) &&
        (field.kind !== 'formula' ||
          field.numberFormat === undefined ||
          field.formula !== undefined),
    ),
  )
const itemType: z.ZodMiniType<
  Pick<
    Schemas['ProjectWorkItemType'],
    'id' | 'key' | 'name' | 'roleIds' | 'workflowIds'
  > &
    Partial<
      Pick<
        Schemas['ProjectWorkItemType'],
        | 'isTask'
        | 'disabled'
        | 'visibility'
        | 'readGroupIds'
        | 'visibilityRules'
        | 'createFormId'
        | 'detailFormId'
        | 'workflowSelectionRules'
        | 'defaultWorkflowId'
      >
    > & {
      actionPolicy?: z.output<typeof actionPolicy>
      terminationReasons?: NonNullable<z.output<typeof terminationReasons>>
      sprint?: Schemas['SprintSettings']
      fieldBindings: (Pick<Schemas['ProjectFieldBinding'], 'fieldId'> &
        Partial<
          Pick<
            Schemas['ProjectFieldBinding'],
            | 'required'
            | 'readRoleIds'
            | 'readGroupIds'
            | 'writeRoleIds'
            | 'writeGroupIds'
          >
        > & {
          defaultValue?: unknown
        })[]
    }
> = z.looseObject({
  id,
  key: id,
  name,
  isTask: z.exactOptional(z.boolean()),
  disabled: z.exactOptional(z.boolean()),
  visibility: z.exactOptional(z.enum(['project', 'participants'])),
  readGroupIds: groupIds,
  visibilityRules: z.exactOptional(visibilityRules),
  actionPolicy: z.exactOptional(actionPolicy),
  terminationReasons,
  sprint: z.exactOptional(
    z.looseObject({
      itemRelationIds: z.array(id).check(z.minLength(1), z.maxLength(10)),
    }),
  ),
  fieldBindings: z
    .array(
      z.looseObject({
        fieldId: id,
        required: z.exactOptional(z.boolean()),
        defaultValue: z.exactOptional(z.unknown()),
        readRoleIds: z.exactOptional(z.array(id).check(z.maxLength(80))),
        readGroupIds: groupIds,
        writeRoleIds: z.exactOptional(z.array(id).check(z.maxLength(80))),
        writeGroupIds: groupIds,
      }),
    )
    .check(z.maxLength(80)),
  createFormId: z.exactOptional(id),
  detailFormId: z.exactOptional(id),
  roleIds: z.array(id).check(z.maxLength(80)),
  workflowIds: z.array(id).check(z.maxLength(80)),
  defaultWorkflowId: z.exactOptional(id),
  workflowSelectionRules: selectionRules(true),
})
type Layout = Schemas['ProjectDetailLayout']
const layout: z.ZodMiniType<{
  tabs: Pick<Layout['tabs'][number], 'id' | 'name' | 'groups'>[]
}> = z.looseObject({
  tabs: z
    .array(
      z.looseObject({
        id,
        name,
        groups: z
          .array(
            z.looseObject({
              id,
              name,
              fieldIds: z.array(id).check(z.minLength(1), z.maxLength(80)),
            }),
          )
          .check(z.maxLength(24)),
      }),
    )
    .check(z.minLength(1), z.maxLength(12)),
})
const condition = z.exactOptional(
  z.looseObject({ fieldId: id, equals: z.union([z.boolean(), z.string()]) }),
)
type FormFieldSchema = Schemas['ProjectForm']['fields'][number]
const form: z.ZodMiniType<
  Pick<
    Schemas['ProjectForm'],
    'id' | 'key' | 'name' | 'typeId' | 'context' | 'requiredRoleIds'
  > & {
    fields: (Pick<
      FormFieldSchema,
      'fieldId' | 'requiredWhen' | 'visibleWhen' | 'readOnlyWhen'
    > &
      Partial<Pick<FormFieldSchema, 'required'>>)[]
    detailLayout?: z.output<typeof layout>
  }
> = z.looseObject({
  id,
  key: id,
  name,
  typeId: id,
  context: z.enum(['create', 'detail', 'transition']),
  requiredRoleIds: z.exactOptional(z.array(id).check(z.maxLength(80))),
  fields: z
    .array(
      z.looseObject({
        fieldId: id,
        required: z.exactOptional(z.boolean()),
        requiredWhen: condition,
        visibleWhen: condition,
        readOnlyWhen: condition,
      }),
    )
    .check(z.maxLength(80)),
  detailLayout: z.exactOptional(layout),
})
type RoleSchema = Schemas['ProjectRoleDefinition']
const role: z.ZodMiniType<
  Omit<RoleSchema, 'multiple'> & Partial<Pick<RoleSchema, 'multiple'>>
> = z.looseObject({
  id,
  key: id,
  name,
  multiple: z.exactOptional(z.boolean()),
})
type WorkflowSchema = Schemas['ProjectWorkflow']
type StatusSchema = WorkflowSchema['statuses'][number]
const status: z.ZodMiniType<
  Pick<StatusSchema, 'id' | 'name' | 'category' | 'color'> &
    Partial<Pick<StatusSchema, 'archiveOnEnter'>>
> = z
  .looseObject({
    id,
    name,
    category: z.enum(['todo', 'in_progress', 'done']),
    color: statusColor,
    archiveOnEnter: z.exactOptional(z.boolean()),
  })
  .check(
    z.refine(
      (status) => status.archiveOnEnter !== true || status.category === 'done',
    ),
  )
type RuleSchema = Schemas['ProjectNodeConclusionRule']
type ConclusionRule = Pick<
  RuleSchema,
  'optionId' | 'whenOptionIds' | 'comparison' | 'percent'
> &
  Partial<Pick<RuleSchema, 'source'>> & {
    quorum?: unknown
    requiredElementsOnly?: unknown
  }
const outcome = z.enum(['passed', 'failed', 'neutral'])
const conclusionIds = z.array(id).check(z.minLength(1), z.maxLength(10))
const rule = z.looseObject({
  optionId: id,
  whenOptionIds: conclusionIds,
  source: z.exactOptional(z.enum(['personal', 'elements'])),
  quorum: z.exactOptional(z.unknown()),
  requiredElementsOnly: z.exactOptional(z.unknown()),
})
const conclusionRule: z.ZodMiniType<ConclusionRule> = z.discriminatedUnion(
  'comparison',
  [
    z.extend(rule, {
      comparison: z.enum(['veto', 'unanimous']),
      percent: z.exactOptional(z.never()),
    }),
    z.extend(rule, {
      comparison: z.literal('at_least'),
      percent: z.int().check(z.gte(0), z.lte(100)),
    }),
    z.extend(rule, {
      comparison: z.literal('more_than'),
      percent: z.int().check(z.gte(0), z.lte(99)),
    }),
  ],
)
type ConclusionSchema = Schemas['ProjectNodeConclusion']
const conclusion: z.ZodMiniType<
  Pick<ConclusionSchema, 'options' | 'overall' | 'fallbackOptionId'> &
    Partial<Pick<ConclusionSchema, 'comment' | 'requirePass'>> & {
      rules?: ConclusionRule[]
    }
> = z.looseObject({
  options: z
    .array(
      z.looseObject({
        id,
        name: z.string().check(z.minLength(1), z.maxLength(40)),
        outcome,
      }),
    )
    .check(z.minLength(2), z.maxLength(10)),
  comment: z.exactOptional(z.enum(['none', 'optional', 'required'])),
  requirePass: z.exactOptional(z.boolean()),
  overall: z.exactOptional(z.enum(['rule', 'independent'])),
  rules: z.exactOptional(
    z.array(conclusionRule).check(z.minLength(1), z.maxLength(10)),
  ),
  fallbackOptionId: z.exactOptional(id),
})
const nodeFlow: z.ZodMiniType<
  Pick<
    Schemas['ProjectNodeFlow'],
    'startNodeId' | 'inProgressStatusId' | 'completedStatusId'
  > & {
    nodes: {
      id: string
      name: string
      completion?: 'any' | 'all' | 'automatic'
      completionTips?: string
      assigneeMode?: '' | 'role_linked' | 'direct' | 'role_scope'
      roleIds?: string[]
      milestone?: boolean
      baseDurationWorkdays?: number
      conclusion?: z.output<typeof conclusion>
      formId?: string
      resourceId?: string
      returnToNodeIds?: string[]
    }[]
    edges: Pick<
      Schemas['ProjectNodeEdge'],
      'from' | 'to' | 'condition' | 'conclusionIds' | 'otherwise'
    >[]
  }
> = z.looseObject({
  // Empty while somebody still works on it.
  startNodeId: z.string(),
  inProgressStatusId: z.string(),
  completedStatusId: z.string(),
  nodes: z
    .array(
      z.looseObject({
        id,
        name,
        completionTips,
        completion: z.exactOptional(z.enum(['any', 'all', 'automatic'])),
        restricted: z.exactOptional(z.boolean()),
        assigneeMode: z.exactOptional(
          z.enum(['', 'role_linked', 'direct', 'role_scope']),
        ),
        roleIds: z.exactOptional(z.array(id).check(z.maxLength(80))),
        milestone: z.exactOptional(z.boolean()),
        baseDurationWorkdays: z.exactOptional(
          z.int().check(z.gte(1), z.lte(366)),
        ),
        conclusion: z.exactOptional(conclusion),
        formId: z.exactOptional(id),
        resourceId: z.exactOptional(id),
        returnToNodeIds: z.exactOptional(z.array(id).check(z.maxLength(50))),
      }),
    )
    .check(z.maxLength(50)),
  edges: z
    .array(
      z.looseObject({
        from: id,
        to: id,
        condition: z.exactOptional(
          z.looseObject({
            fieldId: id,
            equals: z.union([z.string(), z.boolean()]),
          }),
        ),
        conclusionIds: z.exactOptional(conclusionIds),
        otherwise: z.exactOptional(z.boolean()),
      }),
    )
    .check(z.maxLength(250)),
})
const workflow: z.ZodMiniType<
  Pick<WorkflowSchema, 'id' | 'key' | 'name' | 'initialStatusId'> & {
    statuses: z.output<typeof status>[]
    transitions: Pick<
      WorkflowSchema['transitions'][number],
      'from' | 'to' | 'roleIds' | 'formId'
    >[]
    nodeFlow?: z.output<typeof nodeFlow>
  }
> = z.looseObject({
  id,
  key: id,
  name,
  // Empty while somebody still works on it.
  initialStatusId: z.string(),
  statuses: z.array(status).check(z.maxLength(50)),
  transitions: z
    .array(
      z.looseObject({
        from: id,
        to: id,
        roleIds: z.exactOptional(z.array(id).check(z.maxLength(80))),
        formId: z.exactOptional(id),
      }),
    )
    .check(z.maxLength(500)),
  nodeFlow: z.exactOptional(nodeFlow),
})
const relation: z.ZodMiniType<
  Pick<
    Schemas['Relation'],
    | 'id'
    | 'name'
    | 'reverseName'
    | 'sourceTypeId'
    | 'targetTypeId'
    | 'sourceMax'
    | 'targetMax'
  > &
    Partial<Pick<Schemas['Relation'], 'hierarchy'>>
> = z.looseObject({
  id,
  name,
  reverseName: name,
  sourceTypeId: id,
  targetTypeId: id,
  sourceMax: z.exactOptional(z.int().check(z.positive())),
  targetMax: z.exactOptional(z.int().check(z.positive())),
  hierarchy: z.exactOptional(z.boolean()),
})
const configuration = z.looseObject({
  types: z.array(itemType).check(z.maxLength(80)),
  fields: z.array(field).check(z.maxLength(320)),
  forms: z.array(form).check(z.maxLength(240)),
  roles: z.array(role).check(z.maxLength(160)),
  relations: z.array(relation).check(z.maxLength(150)),
  workflows: z.array(workflow).check(z.maxLength(160)),
})
const draftRevision = z.int().check(z.nonnegative())
const draft = z.object({
  revision: draftRevision,
  baseProjectRevision: positiveRevision,
  configuration,
})
const savedDraft = z.strictObject({
  revision: draftRevision,
  baseProjectRevision: positiveRevision,
  configuration,
})
const release = z.object({ revision: positiveRevision, configuration })
const releaseSummary: z.ZodMiniType<
  Pick<
    Schemas['ProjectDefinitionReleaseSummary'],
    'revision' | 'publishedAt' | 'isCurrent' | 'restoredFromRevision'
  > & { workflowUpgradeState?: string }
> = z.object({
  revision: positiveRevision,
  publishedAt: z.iso.datetime({ offset: true }),
  isCurrent: z.boolean(),
  restoredFromRevision: z.exactOptional(positiveRevision),
  workflowUpgradeState: z.exactOptional(displayKind),
})
const releases = z.object({
  items: z.array(releaseSummary),
  nextBeforeRevision: z.exactOptional(positiveRevision),
})
const workflowUpgrade: z.ZodMiniType<
  Pick<
    Schemas['ProjectWorkflowUpgradeStatus'],
    'upgraded' | 'needsConfirmation'
  > & { state: string }
> = z.object({
  state: displayKind,
  upgraded: z.int().check(z.nonnegative()),
  needsConfirmation: z.int().check(z.nonnegative()),
})
const workspace = z.object({ configRevision: positiveRevision })

const draftAt = {
  revision: positiveRevision,
  baseProjectRevision: positiveRevision,
}
const previewQuestion: z.ZodMiniType<Body<'previewProjectDefinitionDraft'>> =
  z.strictObject({ ...draftAt, autoUpgradeUnfinished: z.boolean() })
const publication: z.ZodMiniType<Body<'publishProjectDefinitionDraft'>> =
  z.strictObject({
    ...draftAt,
    previewHash: z.exactOptional(z.string()),
    autoUpgradeUnfinished: z.boolean(),
  })
const restoring: z.ZodMiniType<Body<'restoreProjectDefinitionDraft'>> =
  z.strictObject({
    revision: draftRevision,
    baseProjectRevision: positiveRevision,
  })

type Preview = Schemas['ProjectDefinitionPublishPreview']
const change: z.ZodMiniType<
  Pick<Preview['changes'][number], 'id' | 'name'> & {
    kind: string
    action: string
  }
> = z.object({
  kind: displayKind,
  id,
  name: z.string(),
  action: displayKind,
})
const comparing: z.ZodMiniType<Body<'compareProjectDefinitionReleases'>> =
  z.strictObject({
    fromRevision: positiveRevision,
    toRevision: positiveRevision,
  })
const comparison = z.object({ changes: z.array(change) })
const impact: z.ZodMiniType<Preview['affectedTypes'][number]> = z.object({
  typeId: id,
  activeRecordCount: z.int().check(z.nonnegative()),
  archivedRecordCount: z.int().check(z.nonnegative()),
})
const issue = z.object({
  code: z.string(),
  location: z.exactOptional(
    z.object({
      name: z.exactOptional(z.string()),
      itemName: z.exactOptional(z.string()),
      workItemTypeName: z.exactOptional(z.string()),
    }),
  ),
})
const preview = z.object({
  changes: z.array(change),
  affectedTypes: z.array(impact),
  issues: z.array(issue),
  previewHash: z.exactOptional(z.string()),
  // Only an answer about an upgrade counts the items.
  workflowUpgrade: z.exactOptional(
    z.object({
      eligible: z.int().check(z.nonnegative()),
      needsConfirmation: z.int().check(z.nonnegative()),
    }),
  ),
})
const published = z.object({ revision: positiveRevision })

const draftPath = '/open/v1/projects/{projectId}/definition-draft'
const releasesPath = '/open/v1/projects/{projectId}/definition-releases'
const guarded = {
  preconditions: ['draftRevision', 'baseProjectRevision'],
  conflicts: {
    stale_config_revision: 'diff',
    stale_project_definition_draft: 'diff',
  },
} as const

const registry: Registry = [
  ['getProjectWorkspace', read('/open/v1/projects/{projectId}/workspace')],
  ['getProjectDefinitionDraft', read(draftPath)],
  [
    'saveProjectDefinitionDraft',
    { ...send('PUT', draftPath, savedDraft), ...guarded },
  ],
  [
    'previewProjectDefinitionDraft',
    { ...send('POST', draftPath + ':preview', previewQuestion), ...guarded },
  ],
  [
    'publishProjectDefinitionDraft',
    {
      ...send('POST', draftPath + ':publish', publication),
      ...guarded,
      conflicts: {
        ...guarded.conflicts,
        stale_project_definition_preview: 'repreview',
      },
    },
  ],
  [
    'listProjectDefinitionReleases',
    { ...read(releasesPath), query: ['limit', 'beforeRevision'] },
  ],
  ['getProjectDefinitionRelease', read(releasesPath + '/{definitionRevision}')],
  [
    'compareProjectDefinitionReleases',
    send('POST', releasesPath + ':compare', comparing),
  ],
  [
    'getProjectWorkflowUpgrade',
    {
      ...read(releasesPath + '/{definitionRevision}/workflow-upgrade'),
      query: ['limit'],
    },
  ],
  [
    'restoreProjectDefinitionDraft',
    {
      ...send(
        'POST',
        releasesPath + '/{definitionRevision}:restore-draft',
        restoring,
      ),
      ...guarded,
    },
  ],
]

export function connectDefinition(token: Token) {
  const request = createTransport(registry, token)
  async function listReleases(
    projectId: string,
    limit: number,
    beforeRevision: number | undefined,
    signal: Cancellation,
  ) {
    const { value } = await request('listProjectDefinitionReleases', {
      params: { projectId },
      query: {
        limit: String(limit),
        ...(beforeRevision !== undefined && {
          beforeRevision: String(beforeRevision),
        }),
      },
      signal,
    })
    return releases.parse(value)
  }
  return {
    listReleases,
    readBusinessLines: businessLineReader(token),
    compareReleases: async (
      projectId: string,
      body: z.input<typeof comparing>,
      signal: Cancellation,
    ) => {
      const { value } = await request('compareProjectDefinitionReleases', {
        params: { projectId },
        body,
        signal,
      })
      return comparison.parse(value).changes
    },
    // Only the counts, so one item is enough.
    readWorkflowUpgrade: async (
      projectId: string,
      definitionRevision: number,
      signal: Cancellation,
    ) => {
      const { value } = await request('getProjectWorkflowUpgrade', {
        params: { projectId, definitionRevision: String(definitionRevision) },
        query: { limit: '1' },
        signal,
      })
      return workflowUpgrade.parse(value)
    },
    // The version of the project that a draft builds on.
    readProjectRevision: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectWorkspace', {
        params: { projectId },
        signal,
      })
      return workspace.parse(value).configRevision
    },
    readDraft: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectDefinitionDraft', {
        params: { projectId },
        signal,
      })
      return draft.parse(value)
    },
    readCurrentRelease: async (projectId: string, signal: Cancellation) => {
      const { items } = await listReleases(projectId, 1, undefined, signal)
      const current = items.find((one) => one.isCurrent)
      if (!current) throw new Error('DEFINITION_RELEASE_MISSING')
      const answer = await request('getProjectDefinitionRelease', {
        params: { projectId, definitionRevision: String(current.revision) },
        signal,
      })
      return release.parse(answer.value)
    },
    saveDraft: async (projectId: string, body: object) => {
      const { value } = await request('saveProjectDefinitionDraft', {
        params: { projectId },
        body,
      })
      return draft.parse(value)
    },
    restoreDraft: async (
      projectId: string,
      definitionRevision: number,
      body: Body<'restoreProjectDefinitionDraft'>,
    ) => {
      const { value } = await request('restoreProjectDefinitionDraft', {
        params: { projectId, definitionRevision: String(definitionRevision) },
        body,
      })
      return draft.parse(value)
    },
    previewDraft: async (
      projectId: string,
      body: z.input<typeof previewQuestion>,
    ) => {
      const { value } = await request('previewProjectDefinitionDraft', {
        params: { projectId },
        body,
      })
      return preview.parse(value)
    },
    publishDraft: async (
      projectId: string,
      body: z.input<typeof publication>,
    ) => {
      const { value } = await request('publishProjectDefinitionDraft', {
        params: { projectId },
        body,
      })
      return published.parse(value)
    },
  }
}
