import type { Definition, Field, FlowEdge } from '../api'
import { conditionHolds, openDeciders } from '../forms/asked'
import { conditionOn } from '../forms/needs'
import { typesWith } from '../workflows/edit'
import type { Review } from './review'

// When an item takes a way.
export const allRules = ['always', 'condition', 'otherwise', 'review'] as const
export type Rule = (typeof allRules)[number]

export function ruleOf({
  condition,
  conclusionIds,
  otherwise,
}: FlowEdge): Rule {
  if (conclusionIds) return 'review'
  if (condition) return 'condition'
  return otherwise === true ? 'otherwise' : 'always'
}

const decides = (way: FlowEdge) => {
  const rule = ruleOf(way)
  return rule === 'condition' || rule === 'review'
}

const plain = ({ from, to }: FlowEdge): FlowEdge => ({ from, to })

// The rules that a way can have beside the others of the same node.
export function rulesFor(
  ways: readonly FlowEdge[],
  way: FlowEdge,
  fields: readonly Field[],
  review?: Review,
): readonly Rule[] {
  const now = ruleOf(way)
  return allRules.filter((rule) => {
    if (rule === now || rule === 'always') return true
    if (rule === 'review') return review !== undefined
    if (rule === 'condition') return fields.length > 0
    // It says what happens when nothing else decides.
    return ways.some((one) => one !== way && decides(one))
  })
}

// Without a way that decides there is no otherwise, and there is one at most.
function settle(ways: readonly FlowEdge[], last: string) {
  const some = ways.some(decides)
  return ways.map((way) =>
    way.otherwise === true && (!some || way.to !== last) ? plain(way) : way,
  )
}

export function withWay(ways: readonly FlowEdge[], next: FlowEdge) {
  const last =
    next.otherwise === true
      ? next.to
      : (ways.find((way) => way.otherwise === true && way.to !== next.to)?.to ??
        '')
  return settle(
    ways.map((way) => (way.to === next.to ? next : way)),
    last,
  )
}

export function withRule(
  way: FlowEdge,
  rule: Rule,
  fields: readonly Field[],
): FlowEdge {
  if (rule === ruleOf(way)) return way
  const condition = rule === 'condition' ? conditionOn(fields.at(0)) : undefined
  return {
    ...plain(way),
    ...(condition && { condition }),
    ...(rule === 'review' && { conclusionIds: [] }),
    ...(rule === 'otherwise' && { otherwise: true }),
  }
}

// The fields that can decide about a way: every item of the workflow has them, and
// everybody can see them.
export const decidersOf = (
  definition: Definition,
  workflowId: string,
): readonly Field[] =>
  openDeciders(definition.fields, typesWith(definition, workflowId))

// All of the chosen conclusions must still be there.
export function conclusionNames(
  ids: readonly string[],
  options: readonly { readonly id: string; readonly name: string }[] = [],
) {
  const names = ids.flatMap(
    (id) => options.find((one) => one.id === id)?.name ?? [],
  )
  return names.length > 0 && names.length === ids.length ? names : undefined
}

export const lostWay = (
  ways: readonly FlowEdge[],
  fields: readonly Field[],
  review?: Review,
) =>
  ways.find(({ condition, conclusionIds }) =>
    conclusionIds
      ? !conclusionNames(conclusionIds, review?.options)
      : condition !== undefined && !conditionHolds(condition, fields),
  )
