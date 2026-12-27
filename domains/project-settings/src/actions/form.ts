import type { ActionName, ActionRule, Definition, ItemType } from '../api'
import { same } from '../changes'
import { groupSelection, savedGroups, type GroupSelection } from '../groups'
import {
  actions,
  keptInRule,
  kindOfAction,
  peopleGrantsOf,
  peopleIn,
  takesRoles,
  withPeople,
  type PeopleGrant,
  type Who,
} from './kinds'

// Who may perform one action on the items of a type.
export type ActionChoice = {
  readonly action: ActionName
  readonly who: Who
  readonly people: readonly PeopleGrant[]
  readonly roleIds: readonly string[]
  // A grant to applications stays as it came.
  readonly applications: boolean
  readonly groups: GroupSelection
}

export type ActionValues = {
  readonly rules: readonly ActionChoice[]
}

function hasGrant({
  people,
  roleIds,
  applications,
  groups,
}: Omit<ActionChoice, 'action' | 'who'>) {
  return people.length + roleIds.length + groups.ids.length > 0 || applications
}

function choiceOf(
  action: ActionName,
  rule: ActionRule | undefined,
): ActionChoice {
  const people = peopleIn(action, rule)
  const roleIds = takesRoles(action) ? (rule?.roleIds ?? []) : []
  const applications = rule?.applications === true
  const groups = groupSelection(rule?.groupIds)
  const grants = { people, roleIds, applications, groups }
  const who: Who =
    rule === undefined
      ? 'usual'
      : hasGrant(grants)
        ? 'people'
        : kindOfAction(action).adminsOnly === true
          ? 'usual'
          : 'admins'
  return { action, who, ...grants }
}

export const valuesOf = ({ actionPolicy }: ItemType): ActionValues => ({
  rules: actions.map((action) =>
    choiceOf(
      action,
      actionPolicy ? kindOfAction(action).ruleIn(actionPolicy) : undefined,
    ),
  ),
})

// The rules that the person changed since the form opened. The others stay as they are
// in the newest definition, whatever somebody else did with them.
export const changedRules = (
  { rules }: ActionValues,
  start: ActionValues,
): readonly ActionChoice[] =>
  rules.filter((rule) => !start.rules.includes(rule))

export const withChoice = (
  { rules }: ActionValues,
  next: ActionChoice,
): ActionValues => ({
  rules: rules.map((one) => (one.action === next.action ? next : one)),
})

export const withWho = (choice: ActionChoice, who: Who): ActionChoice => ({
  ...choice,
  who,
})

export const withPeopleGrant = (
  choice: ActionChoice,
  grant: PeopleGrant,
  enabled: boolean,
): ActionChoice => ({
  ...choice,
  people: peopleGrantsOf(choice.action).filter((one) =>
    one === grant ? enabled : choice.people.includes(one),
  ),
})

export const withRoles = (
  choice: ActionChoice,
  roleIds: readonly string[],
): ActionChoice => ({
  ...choice,
  roleIds: takesRoles(choice.action) ? roleIds : [],
})

export const ruledCount = ({ rules }: ActionValues): number =>
  rules.filter(({ who }) => who !== 'usual').length

// Actions chosen for certain people where nobody is named yet.
export const emptyRules = ({ rules }: ActionValues): readonly ActionName[] =>
  rules
    .filter((rule) => rule.who === 'people' && !hasGrant(rule))
    .map(({ action }) => action)

function ruleWith(
  before: ActionRule | undefined,
  choice: ActionChoice,
): ActionRule | undefined {
  if (same(choiceOf(choice.action, before), choice)) return before
  if (choice.who === 'usual') return undefined
  if (choice.who === 'admins') return {}
  const base = withPeople(keptInRule(before), choice.people)
  const groupIds = savedGroups(choice.groups, before?.groupIds)
  return {
    ...base,
    ...(choice.roleIds.length > 0 && { roleIds: choice.roleIds }),
    ...(groupIds.length > 0 && { groupIds }),
  }
}

function withActions(type: ItemType, rules: readonly ActionChoice[]): ItemType {
  const { actionPolicy, ...rest } = type
  let nextPolicy = actionPolicy ?? {}
  let changed = false
  for (const choice of rules) {
    const kind = kindOfAction(choice.action)
    const before = actionPolicy ? kind.ruleIn(actionPolicy) : undefined
    const after = ruleWith(before, choice)
    if (after !== before) {
      nextPolicy = kind.withRule(nextPolicy, after)
      changed = true
    }
  }
  if (!changed) return type
  return {
    ...rest,
    ...(Object.keys(nextPolicy).length > 0 && { actionPolicy: nextPolicy }),
  }
}

// Everything else on the type and in its policy stays as it is now.
export const putActions = (
  definition: Definition,
  typeId: string,
  rules: readonly ActionChoice[],
): Definition => ({
  ...definition,
  types: definition.types.map((type) =>
    type.id === typeId ? withActions(type, rules) : type,
  ),
})
