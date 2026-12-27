import * as z from 'zod/mini'
import { distinct } from './fields'
import { id, type Schemas } from './operations'

const grants = z.array(id).check(z.maxLength(80), z.refine(distinct))
export const groupIds = z.exactOptional(grants)

const actionRule = z.strictObject({
  projectEditors: z.exactOptional(z.boolean()),
  creator: z.exactOptional(z.boolean()),
  assignees: z.exactOptional(z.boolean()),
  applications: z.exactOptional(z.boolean()),
  roleIds: z.exactOptional(grants),
  groupIds,
}) satisfies z.ZodMiniType<Partial<Schemas['WorkItemActionRule']>>
const memberRule = actionRule.check(
  z.refine((rule) => rule.applications !== true),
)

export const actionPolicy: z.ZodMiniType<
  Partial<
    Record<keyof Schemas['WorkItemActionPolicy'], z.output<typeof actionRule>>
  >
> = z.strictObject({
  create: z.exactOptional(
    actionRule.check(
      z.refine(
        (rule) =>
          rule.creator !== true &&
          rule.assignees !== true &&
          (rule.roleIds ?? []).length === 0,
      ),
    ),
  ),
  update: z.exactOptional(actionRule),
  batchUpdate: z.exactOptional(actionRule),
  transition: z.exactOptional(memberRule),
  archive: z.exactOptional(memberRule),
  restore: z.exactOptional(memberRule),
  delete: z.exactOptional(memberRule),
  recover: z.exactOptional(memberRule),
  export: z.exactOptional(actionRule),
  teamWorkTime: z.exactOptional(memberRule),
  teamWorkload: z.exactOptional(memberRule),
})

const condition = z
  .strictObject({
    fieldId: id,
    operator: z.enum(['equals', 'not_equals', 'is_empty', 'is_not_empty']),
    value: z.exactOptional(z.union([z.string(), z.boolean(), z.number()])),
  })
  .check(
    z.refine(
      ({ operator, value }) =>
        (operator === 'equals' || operator === 'not_equals') ===
        (value !== undefined),
    ),
  )
const related = z.strictObject({
  relationId: id,
  direction: z.enum(['forward', 'reverse']),
  roleIds: z.exactOptional(grants),
})
const manager = z
  .strictObject({
    source: z.enum(['creator', 'assignee', 'role']),
    scope: z.enum(['direct', 'chain']),
    roleId: z.exactOptional(id),
  })
  .check(
    z.refine(
      ({ source, roleId }) => (source === 'role') === (roleId !== undefined),
    ),
  )

const visibilityRule: z.ZodMiniType<Schemas['WorkItemVisibilityRule']> = z
  .strictObject({
    id,
    name: z.string().check(z.minLength(1), z.maxLength(120)),
    match: z.enum(['all', 'any', 'always']),
    conditions: z.array(condition).check(z.maxLength(12)),
    participants: z.exactOptional(z.boolean()),
    groupIds,
    relatedParticipants: z.exactOptional(
      z.array(related).check(z.maxLength(12)),
    ),
    managersOf: z.exactOptional(
      z.array(manager).check(
        z.maxLength(12),
        z.refine((selectors) =>
          distinct(selectors.map((item) => JSON.stringify(item))),
        ),
      ),
    ),
  })
  .check(
    z.refine(
      ({ match, conditions }) =>
        (match === 'always') === (conditions.length === 0),
    ),
    z.refine(
      (rule) =>
        rule.participants === true ||
        (rule.groupIds?.length ?? 0) > 0 ||
        (rule.relatedParticipants?.length ?? 0) > 0 ||
        (rule.managersOf?.length ?? 0) > 0,
    ),
  )

export const visibilityRules = z.array(visibilityRule).check(z.maxLength(20))
