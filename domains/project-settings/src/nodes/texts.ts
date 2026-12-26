import type { Message, useMessages } from '@aster/i18n/project-settings'
import type { NodeFlowProps } from '@aster/node-flow'
import type { NodeCardProps } from '@aster/ui'
import type { Field, FlowEdge, FlowNode } from '../api'
import { answersOf } from '../forms/asked'
import { allOwners, type Owners } from './form'
import type { RuleProblem } from './review-rules'
import { allRules, conclusionNames, type Rule } from './ways'

type Translate = ReturnType<typeof useMessages>

const owners: Readonly<Record<Owners, Message>> = {
  roles: 'flowOwnersRoles',
  scope: 'flowOwnersScope',
  people: 'flowOwnersPeople',
}
export const ownersTexts = (t: Translate) =>
  allOwners.map((value) => ({ value, label: t(owners[value]) }))
export const ownersOf = (value: string) =>
  allOwners.find((one) => one === value)

export const finishOf = (all: boolean) => (all ? 'all' : 'any')
export const finishes = (t: Translate) =>
  [false, true].map((all) => ({
    value: finishOf(all),
    label: t(all ? 'flowFinishAll' : 'flowFinishAny'),
  }))

const rules: Readonly<Record<Rule, Message>> = {
  always: 'flowRuleAlways',
  condition: 'flowRuleCondition',
  otherwise: 'flowRuleElse',
  review: 'flowRuleReview',
}
export const ruleTexts = (t: Translate, some: readonly Rule[]) =>
  some.map((value) => ({ value, label: t(rules[value]) }))
export const ruleWith = (value: string) =>
  allRules.find((rule) => rule === value)

export function ruleProblemText(t: Translate, problem: RuleProblem) {
  switch (problem.kind) {
    case 'count':
      return t('flowRuleCount')
    case 'choice':
      return t('flowRuleMissing', { number: problem.number })
    case 'percent':
      return t('flowRuleLimit', { number: problem.number, most: problem.most })
    case 'fallback':
      return t('flowOtherwiseMissing')
  }
}

export const listIn = (locale: string) =>
  new Intl.ListFormat(locale, { type: 'unit' })

// Who finishes a node.
function finishText(t: Translate, node: FlowNode) {
  if (node.resourceId !== undefined) return t('flowFinishShared')
  switch (node.completion ?? 'any') {
    case 'automatic':
      return t('flowFinishItself')
    case 'all':
      return t('flowFinishAll')
    case 'any':
      return t('flowFinishAny')
  }
}

// No item is in the definition, so every node looks as if it were still to come.
export const markOf = (
  t: Translate,
  node: FlowNode,
): NodeFlowProps['nodes'][number] => ({
  id: node.id,
  name: node.name,
  state: 'pending',
  stateText: finishText(t, node),
  milestone: node.milestone === true,
})
export const cardStateOf = (
  t: Translate,
  node: FlowNode,
): NodeCardProps['state'] => ({ text: finishText(t, node), hue: 'gray' })

// When an item takes a way, with the name of the node that it leads to.
export function wayText(
  t: Translate,
  { condition, conclusionIds, otherwise }: FlowEdge,
  name: string,
  fields: readonly Field[],
  review: FlowNode['conclusion'],
  list: Intl.ListFormat,
) {
  if (conclusionIds) {
    const names = conclusionNames(conclusionIds, review?.options)
    return names
      ? t('flowWayReview', { name, names: list.format(names) })
      : t('flowWayLost', { name })
  }
  if (otherwise === true) return t('flowWayElse', { name })
  if (!condition) return name
  const field = fields.find(({ id }) => id === condition.fieldId)
  const answer =
    field &&
    answersOf(field, { yes: t('itemsYes'), no: t('itemsNo') }).find(
      ({ equals }) => equals === condition.equals,
    )
  return field && answer
    ? t('flowWayWhen', { name, field: field.name, value: answer.label })
    : t('flowWayLost', { name })
}
