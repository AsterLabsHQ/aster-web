import type { ActionName, ActionRule, Definition, ItemType } from '../api'
import { same } from '../changes'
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
  // The server also knows applications and groups of the organization. They stay as they are.
  readonly applications: boolean
  readonly groups: boolean
}

export type ActionValues = {
  readonly rules: readonly ActionChoice[]
}

function choiceOf(
  action: ActionName,
  rule: ActionRule | undefined,
): ActionChoice {
  const people = peopleIn(action, rule)
  const roleIds = takesRoles(action) ? (rule?.roleIds ?? []) : []
  const applications = rule?.applications === true
  const groups = (rule?.groupIds?.length ?? 0) > 0
  const granted =
    people.length > 0 || roleIds.length > 0 || applications || groups
  const who: Who =
    rule === undefined
      ? 'usual'
      : granted
        ? 'people'
        : kindOfAction(action).adminsOnly === true
          ? 'usual'
          : 'admins'
  return { action, who, people, roleIds, applications, groups }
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

const hasGrant = ({
  people,
  roleIds,
  applications,
  groups,
}: ActionChoice): boolean =>
  people.length > 0 || roleIds.length > 0 || applications || groups

// Actions chosen for certain people where nobody is named yet.
export const emptyRules = ({ rules }: ActionValues): readonly ActionName[] =>
  rules
    .filter((rule) => rule.who === 'people' && !hasGrant(rule))
    .map(({ action }) => action)

// Roles of the rule that the type no longer has. Without them, a rule would silently lose
// who was meant once somebody saves.
export const goneRoles = (
  { roleIds }: Pick<ActionChoice, 'roleIds'>,
  roles: readonly { readonly id: string }[],
): readonly string[] =>
  roleIds.filter((id) => !roles.some((role) => role.id === id))

function ruleWith(
  before: ActionRule | undefined,
  choice: ActionChoice,
): ActionRule | undefined {
  if (same(choiceOf(choice.action, before), choice)) return before
  if (choice.who === 'usual') return undefined
  if (choice.who === 'admins') return {}
  const base = withPeople(keptInRule(before), choice.people)
  return {
    ...base,
    ...(choice.roleIds.length > 0 && { roleIds: choice.roleIds }),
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
