import type { CancellationSignal, NumberFormat, Reading } from '@aster/platform'
import type { EntryIconKey, TagProps } from '@aster/ui'

export type FieldKindName =
  | 'text'
  | 'rich_text'
  | 'number'
  | 'percentage'
  | 'select'
  | 'multi_select'
  | 'tags'
  | 'boolean'
  | 'date'
  | 'date_range'
  | 'url'
  | 'member'
  | 'multi_member'
  | 'attachment'
  | 'compound'
  | 'formula'

export type Option = {
  readonly id: string
  readonly label: string
  readonly color?: TagProps['hue']
  readonly disabled?: boolean
  readonly parentId?: string
}

export type Child = {
  readonly id: string
  readonly name: string
  readonly kind: Exclude<FieldKindName, 'formula' | 'compound' | 'attachment'>
  readonly options?: readonly Option[]
  readonly numberFormat?: NumberFormat
}

export type Field = {
  readonly id: string
  // Formulas and the public API call the field by it. It never changes.
  readonly key: string
  readonly name: string
  readonly kind: FieldKindName
  readonly helpText?: string
  readonly options?: readonly Option[]
  readonly numberFormat?: NumberFormat
  readonly formula?: {
    readonly resultKind: 'number' | 'text' | 'boolean' | 'date'
  }
  readonly children?: readonly Child[]
}

export type FieldBinding = {
  readonly fieldId: string
  // No item of the type goes without it.
  readonly required?: boolean
  // Only the field can say whether this value still fits the draft.
  readonly defaultValue?: unknown
  // Only these can see the field.
  readonly readRoleIds?: readonly string[]
  readonly readGroupIds?: readonly string[]
  // Without them, everybody who can change the item.
  readonly writeRoleIds?: readonly string[]
  readonly writeGroupIds?: readonly string[]
}

export type ActionRule = {
  readonly projectEditors?: boolean
  readonly creator?: boolean
  readonly assignees?: boolean
  readonly applications?: boolean
  readonly roleIds?: readonly string[]
  readonly groupIds?: readonly string[]
}

export type ActionName =
  | 'create'
  | 'update'
  | 'batchUpdate'
  | 'transition'
  | 'archive'
  | 'restore'
  | 'delete'
  | 'recover'
  | 'export'
  | 'teamWorkTime'
  | 'teamWorkload'

export type ActionPolicy = Partial<Record<ActionName, ActionRule>>

export type PermissionGroup = {
  readonly id: string
  readonly name: string
  readonly active: boolean
  readonly spaceId?: string
}

// The conditions and other requirements of a rule go back unchanged.
export type VisibilityRule = {
  readonly id: string
  readonly name: string
  readonly groupIds?: readonly string[]
  readonly participants?: boolean
  readonly relatedParticipants?: readonly object[]
  readonly managersOf?: readonly object[]
}

export type TerminationReason = {
  readonly id: string
  readonly name: string
  readonly disabled?: boolean
}

export type WorkflowSelectionRule = {
  readonly id: string
  readonly workflowId: string
  readonly businessLineKey?: string
  readonly conditions?: readonly Condition[]
}

export type BusinessLine = {
  readonly id: string
  readonly name: string
  readonly parentId?: string
  readonly routingKey?: string
  readonly effectiveActive: boolean
}

export type ItemType = {
  readonly id: string
  // The public API calls the type by it. It never changes.
  readonly key: string
  readonly name: string
  // Its items are the tasks of other items.
  readonly isTask?: boolean
  // Tasks have a schedule of their own.
  readonly overallSchedule?: object
  // Nobody makes new items of it. Those that exist stay.
  readonly disabled?: boolean
  // Who sees its items: everybody in the project, or whoever takes part in one.
  readonly visibility?: 'project' | 'participants'
  readonly readGroupIds?: readonly string[]
  readonly visibilityRules?: readonly VisibilityRule[]
  // Who may do what with its items.
  readonly actionPolicy?: ActionPolicy
  readonly terminationReasons?: readonly TerminationReason[]
  // Its items are sprints, and these relations put the items of other types into them.
  readonly sprint?: { readonly itemRelationIds: readonly string[] }
  readonly fieldBindings: readonly FieldBinding[]
  // What a new item asks for. Without it, for every field.
  readonly createFormId?: string
  // What the page of an item shows. Without it, every field.
  readonly detailFormId?: string
  readonly roleIds: readonly string[]
  // Without one, the items use the workflow that every project has.
  readonly workflowIds: readonly string[]
  // The one for a new item, unless a rule of the type says something else.
  readonly defaultWorkflowId?: string
  readonly workflowSelectionRules?: readonly WorkflowSelectionRule[]
}

// Who somebody is for an item, such as its owner. What they may do there depends on it.
export type Role = {
  readonly id: string
  readonly key: string
  readonly name: string
  // Several people can have it for the same item.
  readonly multiple?: boolean
}

// How far an item is, whatever the project calls the status.
export type Stage = 'todo' | 'in_progress' | 'done'
export type Status = {
  readonly id: string
  readonly name: string
  readonly category: Stage
  readonly color?: TagProps['hue']
  // An item that gets there goes to the archive.
  readonly archiveOnEnter?: boolean
}
// The server also keeps who may do it, and what it asks for.
export type Move = {
  readonly from: string
  readonly to: string
  // Who may make it. Without them, everybody who can change the item.
  readonly roleIds?: readonly string[]
  // What a person fills in on the way.
  readonly formId?: string
}
export type ConclusionOption = {
  readonly id: string
  readonly name: string
  readonly outcome: 'passed' | 'failed' | 'neutral'
}

export type ConclusionRule = {
  readonly optionId: string
  readonly source?: 'personal' | 'elements'
  // For elements these are outcomes.
  readonly whenOptionIds: readonly string[]
  readonly comparison: 'veto' | 'unanimous' | 'at_least' | 'more_than'
  readonly percent?: number
  // Their presence alone means that the rule was made elsewhere.
  readonly quorum?: unknown
  readonly requiredElementsOnly?: unknown
}

export type Conclusion = {
  readonly options: readonly ConclusionOption[]
  readonly comment?: 'none' | 'optional' | 'required'
  readonly requirePass?: boolean
  readonly overall?: 'rule' | 'independent'
  readonly rules?: readonly ConclusionRule[]
  readonly fallbackOptionId?: string
}

// A step of a workflow.
export type FlowNode = {
  readonly id: string
  readonly name: string
  readonly restricted?: boolean
  // Who has to say that it is done: one of its owners, all of them, or nobody.
  readonly completion?: 'any' | 'all' | 'automatic'
  readonly completionTips?: string
  // Where its owners come from. Without it, everybody with one of its roles.
  readonly assigneeMode?: '' | 'role_linked' | 'direct' | 'role_scope'
  readonly roleIds?: readonly string[]
  readonly milestone?: boolean
  // What a person fills in to finish it.
  readonly formId?: string
  // The project keeps everything but its name in one place for several nodes.
  readonly resourceId?: string
  readonly returnToNodeIds?: readonly string[]
  readonly assigneeDefaults?: object
  readonly baseDurationWorkdays?: number
  readonly defaultScheduleMode?: string
  readonly requireActualWorkTime?: boolean
  readonly trackUnscheduled?: boolean
  readonly planDeliverables?: object
  readonly conclusion?: Conclusion
}

// The way from one node to the next. Without a condition, an item always takes it.
export type FlowEdge = {
  readonly from: string
  readonly to: string
  readonly condition?: Condition
  // The review at the end of the node has to come to one of these conclusions.
  readonly conclusionIds?: readonly string[]
  // None of the conditions of the others holds.
  readonly otherwise?: boolean
}

export type NodeFlow = {
  readonly startNodeId: string
  readonly inProgressStatusId: string
  readonly completedStatusId: string
  readonly nodes: readonly FlowNode[]
  readonly edges: readonly FlowEdge[]
  readonly activityDependencies?: readonly {
    readonly targetNodeId: string
    readonly predecessorNodeId: string
  }[]
  readonly scheduleRules?: readonly {
    readonly sourceNodeId: string
    readonly targetNodeId: string
  }[]
  readonly crossProjectDateRulePresets?: readonly { readonly nodeId: string }[]
}

export type Workflow = {
  readonly id: string
  readonly key: string
  readonly name: string
  readonly initialStatusId: string
  readonly statuses: readonly Status[]
  readonly transitions: readonly Move[]
  // Its steps are nodes, and those drive the status.
  readonly nodeFlow?: NodeFlow
}

type FormGroup = {
  readonly id: string
  readonly name: string
  readonly fieldIds: readonly string[]
}
export type FormTab = {
  readonly id: string
  readonly name: string
  readonly groups: readonly FormGroup[]
  readonly relatedViews?: readonly object[]
}
// Another field decides about this one when it has the value: a yes or no, or an option.
export type Condition = {
  readonly fieldId: string
  readonly equals: boolean | string
}
export type FormField = {
  readonly fieldId: string
  readonly required?: boolean
  readonly requiredWhen?: Condition
  // Only in the forms of a new item and of its page.
  readonly visibleWhen?: Condition
  readonly readOnlyWhen?: Condition
}
export type FormContext = 'create' | 'detail' | 'transition'
export type Form = {
  readonly id: string
  readonly key: string
  readonly name: string
  readonly typeId: string
  // `detail` is the form of the page of an item, `create` that of a new one, and
  // `transition` one for a step of a workflow.
  readonly context: FormContext
  // A new item needs somebody for each of them.
  readonly requiredRoleIds?: readonly string[]
  readonly fields: readonly FormField[]
  readonly detailLayout?: { readonly tabs: readonly FormTab[] }
}

// How an item of one type can belong to an item of another. Both can be the same type.
export type Relation = {
  readonly id: string
  // What the page of the first item calls it.
  readonly name: string
  readonly reverseName: string
  readonly sourceTypeId: string
  readonly targetTypeId: string
  readonly targetFieldId?: string
  readonly targetOptionId?: string
  // How many items of the other type one item can have. Without it, any number.
  readonly sourceMax?: number
  readonly targetMax?: number
  // The first item is the parent of the second one.
  readonly hierarchy?: boolean
}

// What a project tracks. The server keeps more than these pages know, such as rollups.
// Whoever changes it copies the object, so everything else goes back as it came.
export type Definition = {
  readonly fields: readonly Field[]
  readonly types: readonly ItemType[]
  readonly forms: readonly Form[]
  readonly roles: readonly Role[]
  readonly relations: readonly Relation[]
  readonly workflows: readonly Workflow[]
}

// A change that also works for a newer definition than the person saw. `undefined` when
// what the person edited is no longer there.
export type Edit = (definition: Definition) => Definition | undefined

export type Draft = {
  // 0: nobody has changed anything yet.
  readonly revision: number
  // The version of the project that it was saved for.
  readonly projectRevision: number
  readonly definition: Definition
}

export type ProjectSettings = {
  // The version of the project. The server refuses a change that was made to an older one.
  readonly projectRevision: number
  readonly published: {
    readonly revision: number
    readonly definition: Definition
  }
  readonly draft: Draft
}

// An entry in the navigation of the project. It leads to the items of a type.
export type Entry = {
  readonly id: string
  readonly name: string
  readonly typeId: string
  readonly icon?: EntryIconKey
  readonly hidden: boolean
  readonly defaultViewId?: string
  // Only these groups and the administrators see it.
  readonly visibleGroupIds?: string[]
}
export type Navigation = {
  // The version of the project, as in the settings.
  readonly revision: number
  readonly entries: readonly Entry[]
}

export type ChangeKind =
  | 'type'
  | 'field'
  | 'role'
  | 'relation'
  | 'workflow'
  | 'form'
  | 'rollup'
  | 'hierarchy_tree'
  | 'aggregate_field'
  | 'node_resource'
  | 'task_resource'
  | 'review_element'

export type Change = {
  readonly kind: string
  readonly id: string
  readonly name: string
  readonly action: string
}

// Why the server would refuse to publish, and what it is about.
export type Issue = {
  readonly code: string
  readonly place?: string
}

export type Preview = {
  readonly changes: readonly Change[]
  readonly affectedTypes: readonly {
    readonly typeId: string
    readonly count: number
  }[]
  readonly issues: readonly Issue[]
  // What happens to unfinished items, if they are to follow their workflow.
  readonly upgrade?: {
    readonly moving: number
    // Their status has no counterpart, so somebody has to decide.
    readonly staying: number
  }
  // Publishing repeats it, so nobody publishes what they did not see. Without it, nothing
  // can be published.
  readonly hash?: string
}

// What a person decides after they saw the preview.
export type Decision = {
  readonly hash: string
  // Unfinished items follow their workflow. Otherwise they keep the one that they started with.
  readonly upgrade: boolean
}

export type Refusal =
  | 'stale'
  // What publishing would do is not what this person saw.
  | 'repreview'
  | 'forbidden'
  | 'gone'
  | 'invalidDefault'
  | 'invalidGroups'
  | 'invalidField'
  | 'invalidOption'
  | 'invalidStatus'
  | 'invalidNode'
  | 'invalidWorkflowRule'
  | 'invalidWorkflowCondition'
  // It breaks a rule of the server, or something else needs what would go.
  | 'refused'
  | 'failed'

// Each time somebody publishes, the project gets a version that nobody can change.
export type Version = {
  readonly revision: number
  readonly publishedAt: string
  readonly current: boolean
  readonly restoredFrom?: number
  // Whoever published it wanted unfinished items to follow their workflow.
  readonly movesItems: boolean
}
type VersionPage = {
  readonly items: readonly Version[]
  readonly nextCursor?: string
}
export type VersionDetail = {
  // Compared with the version before. The first one has none.
  readonly changes?: readonly Change[]
  readonly upgrade?: {
    // `superseded`: a later version went on with the items.
    readonly state: string
    readonly moved: number
    readonly staying: number
  }
}

export type Basics = {
  readonly name: string
  readonly accessRequestsEnabled: boolean
}

export type ProjectSettingsApi = {
  readonly listBusinessLines: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly BusinessLine[] | null>
  readonly listGroups: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly PermissionGroup[] | null>
  readonly readBasics: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<Basics>
  readonly saveBasics: (
    projectId: string,
    // The server compares the name that the person saw. What is missing stays.
    change: {
      readonly name: string
      readonly expectedName: string
      readonly accessRequestsEnabled?: boolean
    },
  ) => Promise<Basics | Refusal>
  readonly read: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<ProjectSettings>
  readonly save: (
    projectId: string,
    settings: ProjectSettings,
    definition: Definition,
  ) => Promise<Draft | Refusal>
  // The draft becomes what the project used in this version.
  readonly restore: (
    projectId: string,
    settings: ProjectSettings,
    version: number,
  ) => Promise<Draft | Refusal>
  readonly listVersions: (
    projectId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<VersionPage>
  readonly readVersion: (
    projectId: string,
    version: Version,
    signal: CancellationSignal,
  ) => Promise<VersionDetail>
  readonly preview: (
    projectId: string,
    settings: ProjectSettings,
    upgrade: boolean,
  ) => Promise<Preview | Refusal>
  readonly publish: (
    projectId: string,
    settings: ProjectSettings,
    decision: Decision,
  ) => Promise<Refusal | undefined>
  readonly readNavigation: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<Navigation>
  readonly saveNavigation: (
    projectId: string,
    navigation: Navigation,
  ) => Promise<Navigation | Refusal>
  readonly newId: () => string
}

export function groupsReading(
  api: ProjectSettingsApi,
  projectId: string,
): Reading<readonly PermissionGroup[] | null> {
  return {
    kind: 'preview',
    staleTime: 0,
    name: ['project-permission-groups', projectId],
    read: (signal) => api.listGroups(projectId, signal),
  }
}

export function basicsReading(
  api: ProjectSettingsApi,
  projectId: string,
): Reading<Basics> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['project-basics', projectId],
    read: (signal) => api.readBasics(projectId, signal),
  }
}

export function settingsReading(
  api: ProjectSettingsApi,
  projectId: string,
): Reading<ProjectSettings> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['project-settings', projectId],
    read: (signal) => api.read(projectId, signal),
  }
}

export function navigationReading(
  api: ProjectSettingsApi,
  projectId: string,
): Reading<Navigation> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['project-navigation', projectId],
    read: (signal) => api.readNavigation(projectId, signal),
  }
}

export function versionsReading(api: ProjectSettingsApi, projectId: string) {
  return {
    kind: 'metadata' as const,
    staleTime: 0,
    name: ['project-versions', projectId] as const,
    read: (cursor: string | undefined, signal: CancellationSignal) =>
      api.listVersions(projectId, cursor, signal),
  }
}

export function versionReading(
  api: ProjectSettingsApi,
  projectId: string,
  version: Version,
): Reading<VersionDetail> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['project-version', projectId, version.revision],
    read: (signal) => api.readVersion(projectId, version, signal),
  }
}
