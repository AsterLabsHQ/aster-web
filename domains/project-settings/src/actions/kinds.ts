import type { Message } from '@aster/i18n/project-settings'
import type { ActionName, ActionPolicy, ActionRule } from '../api'

const peopleGrants = ['projectEditors', 'creator', 'assignees'] as const
export type PeopleGrant = (typeof peopleGrants)[number]
type Grant = PeopleGrant | 'roles'

export type ActionKind = {
  readonly name: Message
  // Without a rule, only administrators may do it.
  readonly adminsOnly?: true
  // Team summaries need an explicit rule even for administrators.
  readonly offByDefault?: true
  readonly grants: readonly Grant[]
  readonly ruleIn: (policy: ActionPolicy) => ActionRule | undefined
  readonly withRule: (
    policy: ActionPolicy,
    rule: ActionRule | undefined,
  ) => ActionPolicy
}

const allGrants: readonly Grant[] = [...peopleGrants, 'roles']

// Everything these pages know about the grants and the actions of a type.
// A new grant or action is one entry here.
const peopleTable: Readonly<
  Record<
    PeopleGrant,
    {
      readonly label: Message
      readonly in: (rule: ActionRule) => boolean
      readonly with: (rule: ActionRule) => ActionRule
    }
  >
> = {
  projectEditors: {
    label: 'actionEditors',
    in: (rule) => rule.projectEditors === true,
    with: (rule) => ({ ...rule, projectEditors: true }),
  },
  creator: {
    label: 'actionCreator',
    in: (rule) => rule.creator === true,
    with: (rule) => ({ ...rule, creator: true }),
  },
  assignees: {
    label: 'actionAssignees',
    in: (rule) => rule.assignees === true,
    with: (rule) => ({ ...rule, assignees: true }),
  },
}

const actionKinds: Readonly<Record<ActionName, ActionKind>> = {
  create: {
    name: 'actionCreate',
    grants: ['projectEditors'],
    ruleIn: ({ create }) => create,
    withRule: ({ create: _before, ...rest }, create) => ({
      ...rest,
      ...(create !== undefined && { create }),
    }),
  },
  update: {
    name: 'actionUpdate',
    grants: allGrants,
    ruleIn: ({ update }) => update,
    withRule: ({ update: _before, ...rest }, update) => ({
      ...rest,
      ...(update !== undefined && { update }),
    }),
  },
  batchUpdate: {
    name: 'actionBatchUpdate',
    grants: allGrants,
    ruleIn: ({ batchUpdate }) => batchUpdate,
    withRule: ({ batchUpdate: _before, ...rest }, batchUpdate) => ({
      ...rest,
      ...(batchUpdate !== undefined && { batchUpdate }),
    }),
  },
  transition: {
    name: 'actionTransition',
    grants: allGrants,
    ruleIn: ({ transition }) => transition,
    withRule: ({ transition: _before, ...rest }, transition) => ({
      ...rest,
      ...(transition !== undefined && { transition }),
    }),
  },
  archive: {
    name: 'actionArchive',
    grants: allGrants,
    ruleIn: ({ archive }) => archive,
    withRule: ({ archive: _before, ...rest }, archive) => ({
      ...rest,
      ...(archive !== undefined && { archive }),
    }),
  },
  restore: {
    name: 'actionRestore',
    grants: allGrants,
    ruleIn: ({ restore }) => restore,
    withRule: ({ restore: _before, ...rest }, restore) => ({
      ...rest,
      ...(restore !== undefined && { restore }),
    }),
  },
  delete: {
    name: 'actionDelete',
    adminsOnly: true,
    grants: allGrants,
    ruleIn: ({ delete: rule }) => rule,
    withRule: ({ delete: _before, ...rest }, rule) => ({
      ...rest,
      ...(rule !== undefined && { delete: rule }),
    }),
  },
  recover: {
    name: 'actionRecover',
    adminsOnly: true,
    grants: allGrants,
    ruleIn: ({ recover }) => recover,
    withRule: ({ recover: _before, ...rest }, recover) => ({
      ...rest,
      ...(recover !== undefined && { recover }),
    }),
  },
  export: {
    name: 'actionExport',
    grants: allGrants,
    ruleIn: ({ export: rule }) => rule,
    withRule: ({ export: _before, ...rest }, rule) => ({
      ...rest,
      ...(rule !== undefined && { export: rule }),
    }),
  },
  teamWorkTime: {
    name: 'actionTeamTime',
    offByDefault: true,
    grants: allGrants,
    ruleIn: ({ teamWorkTime }) => teamWorkTime,
    withRule: ({ teamWorkTime: _before, ...rest }, teamWorkTime) => ({
      ...rest,
      ...(teamWorkTime !== undefined && { teamWorkTime }),
    }),
  },
  teamWorkload: {
    name: 'actionTeamWorkload',
    offByDefault: true,
    grants: allGrants,
    ruleIn: ({ teamWorkload }) => teamWorkload,
    withRule: ({ teamWorkload: _before, ...rest }, teamWorkload) => ({
      ...rest,
      ...(teamWorkload !== undefined && { teamWorkload }),
    }),
  },
}

export const actions: readonly ActionName[] = Object.keys(
  actionKinds,
) as ActionName[]

export const kindOfAction = (action: ActionName): ActionKind =>
  actionKinds[action]

export const grantText = (grant: PeopleGrant): Message =>
  peopleTable[grant].label

export const peopleGrantsOf = (action: ActionName): readonly PeopleGrant[] =>
  peopleGrants.filter((grant) => kindOfAction(action).grants.includes(grant))

export const takesRoles = (action: ActionName): boolean =>
  kindOfAction(action).grants.includes('roles')

export const peopleIn = (
  action: ActionName,
  rule: ActionRule | undefined,
): readonly PeopleGrant[] =>
  rule
    ? peopleGrantsOf(action).filter((grant) => peopleTable[grant].in(rule))
    : []

export function keptInRule(before: ActionRule | undefined): ActionRule {
  const {
    projectEditors: _editors,
    creator: _creator,
    assignees: _assignees,
    roleIds: _roles,
    groupIds: _groups,
    ...kept
  } = before ?? {}
  return kept
}

export const withPeople = (
  base: ActionRule,
  people: readonly PeopleGrant[],
): ActionRule =>
  people.reduce((rule, grant) => peopleTable[grant].with(rule), base)

const allWho = ['usual', 'admins', 'people'] as const
export type Who = (typeof allWho)[number]

export const choicesFor = (
  action: ActionName,
): readonly { readonly value: Who; readonly label: Message }[] =>
  kindOfAction(action).adminsOnly === true
    ? [
        { value: 'usual', label: 'actionAdmins' },
        { value: 'people', label: 'actionPeople' },
      ]
    : [
        {
          value: 'usual',
          label: kindOfAction(action).offByDefault
            ? 'actionOff'
            : 'actionUsual',
        },
        { value: 'admins', label: 'actionAdmins' },
        { value: 'people', label: 'actionPeople' },
      ]

export const whoOf = (value: string): Who | undefined =>
  allWho.find((one) => one === value)
