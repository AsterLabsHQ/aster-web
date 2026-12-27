import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  basicsRenamed: { name: string }
  basicsOvertaken: { name: string }
  relationSprint: { type: string }
  relationSprintLimit: { type: string }
  fieldEdit: { name: string }
  fieldMore: { name: string }
  fieldAdded: { kind: string }
  fieldUpdated: { kind: string }
  fieldUsedBy: { types: string }
  fieldRemove: { name: string }
  optionNumber: { number: number }
  optionName: { name: string }
  optionRemove: { name: string }
  typeFields: { count: number }
  workflowCondition: { name: string; number: number }
  workflowRuleField: { name: string }
  workflowRuleValue: { name: string }
  workflowRuleMissing: { number: number }
  workflowConditionMissing: { number: number }
  workflowRuleEquals: { field: string; value: string }
  typeReasonCount: { count: number }
  typeReasonsEdit: { type: string }
  typeReasonNumber: { number: number }
  typeReasonNames: { most: number }
  typeReasonLimit: { most: number }
  itemPageEdit: { type: string }
  itemPageShows: { count: number }
  pageTabNumber: { number: number }
  pageGroupNumber: { number: number }
  pageNameOf: { name: string }
  pageLoose: { name: string }
  pageEmpty: { name: string }
  pageEmptyTab: { name: string }
  pageMostTabs: { most: number }
  pageMostGroups: { most: number }
  flowNodes: { count: number }
  flowNodesOf: { name: string }
  flowFollows: { names: string }
  flowStuck: { name: string }
  flowLost: { name: string }
  flowTo: { name: string }
  flowField: { name: string }
  flowAnswer: { name: string }
  flowWayWhen: { name: string; field: string; value: string }
  flowWayElse: { name: string }
  flowWayLost: { name: string }
  flowWayReview: { name: string; names: string }
  flowConclusionNumber: { number: number }
  flowOutcome: { name: string }
  flowRuleNumber: { number: number }
  flowRuleAtLeast: { percent: string }
  flowRuleOver: { percent: string }
  flowRuleMissing: { number: number }
  flowRuleLimit: { number: number; most: number }
  flowConclusionsFor: { name: string }
  flowNewAfter: { name: string }
  flowNewBeside: { name: string }
  flowPlaceGone: { name: string }
  edgesMost: { most: number }
  accessEdit: { type: string }
  accessLimits: { who: string; count: number }
  accessRead: { name: string }
  accessWrite: { name: string }
  accessRuleGroups: { name: string }
  accessReadGroups: { name: string }
  accessWriteGroups: { name: string }
  ruleGroupInactive: { name: string }
  ruleGroupSpace: { name: string }
  ruleGroupOrganization: { name: string }
  ruleGroupsLimit: { most: number }
  actionsEdit: { type: string }
  actionRules: { count: number }
  actionWho: { name: string }
  actionRoles: { name: string }
  actionGroups: { name: string }
  stepFormUses: { count: number }
  stepFormDetail: { fields: string; steps: string }
  stepNode: { workflow: string; name: string }
  stepMove: { workflow: string; from: string; to: string }
  limitWho: { from: string; to: string }
  moveName: { from: string; to: string }
  relationMost: { one: string; others: string }
  limitMost: { count: number }
  relationPreview: { from: string; name: string; to: string; reverse: string }
  relationEnds: { from: string; to: string; reverse: string }
  newItemEdit: { type: string }
  newItemAsks: { count: number }
  defaultCount: { count: number }
  defaultEdit: { type: string }
  defaultError: { name: string; problem: string }
  needFor: { name: string }
  conditionField: { name: string }
  conditionAnswer: { name: string }
  conditionBroken: { name: string }
  rulesOf: { name: string }
  ruleShowField: { name: string }
  ruleShowAnswer: { name: string }
  ruleCloseField: { name: string }
  ruleCloseAnswer: { name: string }
  ruleBroken: { name: string }
  ruleCircle: { name: string }
  workflowStatuses: { count: number }
  versionName: { version: number }
  versionPublished: { date: string }
  versionPublishedFrom: { date: string; version: number }
  versionShowOf: { version: number }
  versionMore: { version: number }
  versionRestoreTitle: { version: number }
  versionRestored: { version: number }
  versionMoving: { count: number }
  versionMoved: { count: number }
  versionMovedOn: { count: number }
  versionMoveStopped: { count: number }
  versionStaying: { count: number }
  statusNumber: { number: number }
  statusNames: { most: number }
  stageFor: { name: string }
  movesFrom: { name: string }
  movesMissing: { name: string }
  movesMost: { most: number }
  upgradeMoving: { count: number }
  upgradeStaying: { count: number }
  entryAddFor: { name: string }
  entryUnpublished: { types: string }
  changeAdded: { part: string }
  changeUpdated: { part: string }
  changeRemoved: { part: string }
  changeAffects: { count: number }
  issueOther: { code: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('settings')
