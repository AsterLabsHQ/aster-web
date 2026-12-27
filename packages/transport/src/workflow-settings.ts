import * as z from 'zod/mini'
import { distinct } from './fields'
import { id, type Schemas } from './operations'

export const completionTips = z.exactOptional(
  z
    .string()
    .check(
      z.refine(
        (text) => Array.from(text).length <= 1000 && !text.includes('\0'),
      ),
    ),
)
const condition = {
  fieldId: id,
  equals: z.union([z.boolean(), z.string()]),
}

// The editable draft must keep data it doesn't render at every level.
export function selectionRules(draft: boolean) {
  const rule = {
    id,
    workflowId: id,
    businessLineKey: z.exactOptional(id),
    conditions: z.exactOptional(
      z
        .array(draft ? z.looseObject(condition) : z.strictObject(condition))
        .check(
          z.maxLength(8),
          z.refine((all) => distinct(all.map((one) => one.fieldId))),
        ),
    ),
  }
  return z.exactOptional(
    z.array(draft ? z.looseObject(rule) : z.strictObject(rule)).check(
      z.maxLength(40),
      z.refine(
        (rules) =>
          distinct(rules.map((one) => one.id)) &&
          rules.every(
            (one) =>
              one.businessLineKey !== undefined ||
              (one.conditions?.length ?? 0) > 0,
          ),
      ),
    ) satisfies z.ZodMiniType<Schemas['WorkflowSelectionRules']>,
  )
}
