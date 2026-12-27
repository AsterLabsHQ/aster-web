import * as z from 'zod/mini'
import {
  changedTitle,
  field,
  owners,
  recordFields,
  statusColor,
  transition,
  workflow,
  type FormField,
  type Workflow,
} from './fields'
import { id, moment, recordId, type Schemas } from './operations'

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
export const moveReference: z.ZodMiniType<Schemas['RecordMoveReference']> =
  z.object({
    projectId: id,
    recordId,
    title: z.string(),
    displayCode: z.exactOptional(z.string()),
  })
export const record = z.object({
  ...recordFields,
  movedFrom: z.exactOptional(moveReference),
  movedTo: z.exactOptional(moveReference),
  title: changedTitle,
  archivedAt: z.exactOptional(moment),
  // Only a reading has it. Answers to changes do not.
  statusColor,
  roleDefinitions,
  roleAssignments,
  hasNodeFlow: z.exactOptional(z.boolean()),
  hasNewWorkflowVersion: z.boolean(),
  workflowId: z.exactOptional(id),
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
    | 'movedFrom'
    | 'movedTo'
    | 'archivedAt'
    | 'statusColor'
    | 'roleAssignments'
    | 'hasNodeFlow'
    | 'hasNewWorkflowVersion'
    | 'workflowId'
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
