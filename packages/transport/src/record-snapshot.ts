import * as z from 'zod/mini'
import {
  changedTitle,
  field,
  owners,
  recordFields,
  transition,
  workflow,
  type FormField,
  type Workflow,
} from './fields'
import { displayKind, id, moment, type Schemas } from './operations'

export const projectPath = '/open/v1/projects/{projectId}'
export const recordPath = projectPath + '/records/{recordId}'
export type RecordParams = { projectId: string; recordId: string }

export const roleDefinitions = z.exactOptional(
  z.array(
    z.object({
      id,
      name: z.string().check(z.minLength(1)),
      multiple: z.exactOptional(z.boolean()),
    }),
  ),
)
export type Roles = {
  roleDefinitions?: (Pick<Schemas['ProjectRoleDefinition'], 'id' | 'name'> &
    Partial<Pick<Schemas['ProjectRoleDefinition'], 'multiple'>>)[]
}
export const roleAssignments = z.exactOptional(
  z
    .record(id, owners)
    .check(z.refine((roles) => Object.keys(roles).length <= 80)),
)
export const record = z.object({
  ...recordFields,
  title: changedTitle,
  archivedAt: z.exactOptional(moment),
  roleDefinitions,
  roleAssignments,
  hasNodeFlow: z.exactOptional(z.boolean()),
  hasNewWorkflowVersion: z.boolean(),
  workflow: z.exactOptional(workflow),
  flowTransitions: z.exactOptional(
    z.array(
      z.object({
        ...transition,
        form: z.exactOptional(
          z.object({ name: z.string(), fields: z.array(field) }),
        ),
      }),
    ),
  ),
}) satisfies z.ZodMiniType<
  Pick<
    Schemas['WorkItemSnapshot'],
    | keyof typeof recordFields
    | 'title'
    | 'archivedAt'
    | 'roleAssignments'
    | 'hasNodeFlow'
    | 'hasNewWorkflowVersion'
  > &
    Roles & {
      workflow?: Workflow
      flowTransitions?: (Schemas['WorkflowTransition'] & {
        form?: { name: string; fields: FormField[] }
      })[]
    }
>

export function requestedRecord({ recordId }: RecordParams, value: unknown) {
  const item = record.parse(value)
  if (item.id !== recordId) throw new Error('RECORD_ID')
  return item
}

export const historyEntry = z.object({
  id,
  type: displayKind,
  occurredAt: moment,
  actor: z.object({
    id: z.string(),
    name: z.string(),
    kind: z.exactOptional(displayKind),
  }),
  data: z.record(z.string(), z.unknown()),
  changes: z.exactOptional(
    z.array(
      z.object({
        field: z.string().check(z.minLength(1)),
        fieldId: z.exactOptional(id),
        // The opinion of a review is an object of its own.
        before: z.unknown(),
        after: z.unknown(),
      }),
    ),
  ),
})
