import type { Definition, Field, FlowEdge } from '../api'
import { answersOf } from '../forms/asked'
import { conditionOn } from '../forms/needs'
import { typesWith } from '../workflows/edit'

// When an item takes a way. Only a review that the server keeps makes one of the last sort.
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
): readonly Rule[] {
  const now = ruleOf(way)
  return allRules.filter((rule) => {
    if (rule === now || rule === 'always') return true
    if (rule === 'review') return false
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
    ...(rule === 'otherwise' && { otherwise: true }),
  }
}

// The fields that can decide about a way: every item of the workflow has them, and
// everybody can see them.
export function decidersOf(
  definition: Definition,
  workflowId: string,
): readonly Field[] {
  const types = typesWith(definition, workflowId)
  return definition.fields.filter(
    (field) =>
      answersOf(field, { yes: '', no: '' }).length > 0 &&
      types.every(({ fieldBindings }) =>
        fieldBindings.some(
          ({ fieldId, readRoleIds = [], readGroupIds = [] }) =>
            fieldId === field.id &&
            readRoleIds.length + readGroupIds.length === 0,
        ),
      ),
  )
}

// The first way whose field or value is gone.
export const lostWay = (ways: readonly FlowEdge[], fields: readonly Field[]) =>
  ways.find(({ condition }) => {
    if (!condition) return false
    const field = fields.find(({ id }) => id === condition.fieldId)
    return (
      !field ||
      answersOf(field, { yes: '', no: '' }).every(
        ({ equals }) => equals !== condition.equals,
      )
    )
  })
