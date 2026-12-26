import type { Conclusion, ConclusionOption, ConclusionRule } from '../api'

export const mostRules = 10
export const comparisons = [
  'veto',
  'unanimous',
  'at_least',
  'more_than',
] as const

export const needsPercent = (comparison: ConclusionRule['comparison']) =>
  comparison === 'at_least' || comparison === 'more_than'

// Keep the form's id separate from everything the server sent.
export type RuleValue = { readonly id: string } & (
  | { readonly kind: 'foreign'; readonly rule: ConclusionRule }
  | {
      readonly kind: 'owners'
      readonly rule: Omit<ConclusionRule, 'percent'> & {
        readonly percent: string
      }
    }
)

export type RuleValues = {
  readonly rules: readonly RuleValue[]
  readonly fallbackOptionId: string
}

function readRule(rule: ConclusionRule, index: number): RuleValue {
  // A saved row keeps its original number as its key even when it moves.
  const id = `saved-${String(index)}`
  if (
    rule.source === 'elements' ||
    'quorum' in rule ||
    'requiredElementsOnly' in rule
  )
    return { id, kind: 'foreign', rule }
  return {
    id,
    kind: 'owners',
    rule: { ...rule, percent: rule.percent?.toString() ?? '' },
  }
}

export const readRules = (conclusion?: Conclusion): RuleValues => ({
  rules: conclusion?.rules?.map(readRule) ?? [],
  fallbackOptionId: conclusion?.fallbackOptionId ?? '',
})

export function firstRule(
  options: readonly ConclusionOption[],
  id: string,
): RuleValue {
  const failed = options.find(({ outcome }) => outcome === 'failed')
  const choice = failed ?? options.at(0)
  return {
    id,
    kind: 'owners',
    rule: {
      comparison: failed ? 'veto' : 'unanimous',
      percent: '',
      whenOptionIds: choice ? [choice.id] : [],
      optionId: choice?.id ?? '',
    },
  }
}

export function firstRules(
  options: readonly ConclusionOption[],
  id: string,
): RuleValues {
  const rule = firstRule(options, id)
  const other = options.find(
    (option) => option.outcome !== 'failed' && option.id !== rule.rule.optionId,
  )
  return { rules: [rule], fallbackOptionId: other?.id ?? '' }
}

export type RuleProblem =
  | { readonly kind: 'count' | 'fallback' }
  | { readonly kind: 'choice'; readonly number: number }
  | { readonly kind: 'percent'; readonly number: number; readonly most: number }

export function rulesProblem({
  options,
  rules,
  fallbackOptionId,
}: RuleValues & Pick<Conclusion, 'options'>): RuleProblem | undefined {
  if (rules.length < 1 || rules.length > mostRules) return { kind: 'count' }
  const known = (id: string) => options.some((option) => option.id === id)
  for (const [index, { kind, rule }] of rules.entries()) {
    const { optionId, whenOptionIds, source, comparison } = rule
    // Element rules match outcomes, but their result still names a conclusion.
    if (
      !known(optionId) ||
      (source !== 'elements' &&
        (whenOptionIds.length === 0 ||
          !whenOptionIds.every(known) ||
          new Set(whenOptionIds).size !== whenOptionIds.length))
    )
      return { kind: 'choice', number: index + 1 }
    if (kind === 'owners' && needsPercent(comparison)) {
      const percent = rule.percent.trim()
      const most = comparison === 'more_than' ? 99 : 100
      if (!/^\d+$/.test(percent) || Number(percent) > most)
        return { kind: 'percent', number: index + 1, most }
    }
  }
  return known(fallbackOptionId) ? undefined : { kind: 'fallback' }
}

function writeRule({ kind, rule }: RuleValue): ConclusionRule {
  if (kind === 'foreign') return rule
  const { percent, ...rest } = rule
  return needsPercent(rule.comparison)
    ? { ...rest, percent: Number(percent) }
    : rest
}

export const writeRules = ({ rules, fallbackOptionId }: RuleValues) => ({
  rules: rules.map(writeRule),
  fallbackOptionId,
})
