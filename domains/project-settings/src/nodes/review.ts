import type { Message, useMessages } from '@aster/i18n/project-settings'
import type { Conclusion, ConclusionOption, FlowNode } from '../api'

export const mostConclusions = 10
export const longestConclusion = 40

export const outcomes = ['passed', 'failed', 'neutral'] as const
export const comments = ['none', 'optional', 'required'] as const
const labels: Readonly<
  Record<
    | ConclusionOption['outcome']
    | Review['comment']
    | NonNullable<Review['overall']>,
    Message
  >
> = {
  passed: 'flowPassed',
  failed: 'flowFailed',
  neutral: 'flowNeutral',
  none: 'flowCommentNone',
  optional: 'needOptional',
  required: 'needAlways',
  independent: 'flowIndependent',
  rule: 'flowRules',
}

export const reviewChoices = (
  t: ReturnType<typeof useMessages>,
  values: readonly (keyof typeof labels)[],
) => values.map((value) => ({ value, label: t(labels[value]) }))

export type Review = {
  readonly options: readonly ConclusionOption[]
  readonly comment: NonNullable<Conclusion['comment']>
  readonly requirePass: boolean
  // Until somebody chooses, the newest rules decide.
  readonly overall?: NonNullable<Conclusion['overall']>
}

function reviewOf(node: FlowNode | undefined): Review | undefined {
  const review = node?.conclusion
  if (!review) return undefined
  return {
    options: review.options,
    comment: review.comment ?? 'optional',
    requirePass: review.requirePass === true,
  }
}

// Until somebody touches the review in the form, the newest one counts.
export type EnteredReview = Review | 'same' | undefined
export const reviewIn = (entered: EnteredReview, node: FlowNode | undefined) =>
  entered === 'same' ? reviewOf(node) : entered

export function newReview(
  newId: () => string,
  passed: string,
  failed: string,
): Review {
  return {
    options: [
      { id: newId(), name: passed, outcome: 'passed' },
      { id: newId(), name: failed, outcome: 'failed' },
    ],
    comment: 'optional',
    requirePass: false,
  }
}

export const hasFailed = ({ options }: Review) =>
  options.some(({ outcome }) => outcome === 'failed')

export const hasRules = (node: FlowNode | undefined) =>
  node?.conclusion?.rules !== undefined

export const overallChoices = (
  node: FlowNode | undefined,
): readonly NonNullable<Review['overall']>[] =>
  hasRules(node) ? ['independent', 'rule'] : ['independent']

// An element has an outcome of its own. Only a person's answer names a conclusion.
export function fixedIds(node: FlowNode | undefined) {
  const { rules = [], fallbackOptionId } = node?.conclusion ?? {}
  const ids = rules.flatMap(({ optionId, source, whenOptionIds }) =>
    source === 'elements' ? [optionId] : [optionId, ...whenOptionIds],
  )
  if (fallbackOptionId !== undefined) ids.push(fallbackOptionId)
  return ids
}

export type ReviewProblem =
  'count' | 'name' | 'long' | 'duplicate' | 'failed' | 'rules'

export function reviewProblem(
  review: Review | undefined,
  all: boolean,
  node: FlowNode | undefined,
): ReviewProblem | undefined {
  if (!review) return undefined
  const { options } = review
  if (
    (hasRules(node) && !all) ||
    fixedIds(node).some((id) => !options.some((option) => option.id === id))
  )
    return 'rules'
  if (options.length < 2 || options.length > mostConclusions) return 'count'
  const names = options.map(({ name }) => name.trim())
  if (names.includes('')) return 'name'
  if (names.some((name) => name.length > longestConclusion)) return 'long'
  if (new Set(names.map((name) => name.toLowerCase())).size !== names.length)
    return 'duplicate'
  return options.every(({ outcome }) => outcome === 'failed')
    ? 'failed'
    : undefined
}

export const overallOf = (
  review: Review,
  conclusion: Conclusion | undefined,
) =>
  conclusion?.rules !== undefined && review.overall !== 'independent'
    ? 'rule'
    : 'independent'

export function withReview(
  { conclusion, ...node }: FlowNode,
  review: Review | undefined,
  all: boolean,
): FlowNode {
  if (!review) return node
  const {
    overall: _overall,
    rules,
    fallbackOptionId,
    requirePass,
    comment,
    ...rest
  } = conclusion ?? {}
  const overall = overallOf(review, conclusion)
  const byRule = all && overall === 'rule'
  return {
    ...node,
    conclusion: {
      ...rest,
      options: review.options.map(({ id, name, outcome }) => {
        const before = conclusion?.options.find((one) => one.id === id)
        return {
          ...before,
          id,
          name: before?.name === name ? name : name.trim(),
          outcome,
        }
      }),
      ...(comment !== undefined || review.comment !== 'optional'
        ? { comment: review.comment }
        : {}),
      ...(hasFailed(review) &&
        (review.requirePass || requirePass !== undefined) && {
          requirePass: review.requirePass,
        }),
      ...(all && { overall }),
      ...(byRule && rules && { rules }),
      ...(byRule && fallbackOptionId !== undefined && { fallbackOptionId }),
    },
  }
}
