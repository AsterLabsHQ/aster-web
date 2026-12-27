import * as z from 'zod/mini'
import { businessLine, directoryRevision } from './business-lines'
import {
  changedTitle,
  changedValues,
  distinct,
  acceptsFormat,
  fieldParts,
  fieldValue,
  lifecycleGrants,
  owners,
  recordRevision,
  schedule,
  type FormField,
} from './fields'
import { id, type Body, type Schemas } from './operations'
import { roleAssignments, roleDefinitions, type Roles } from './record-snapshot'
import { selectionRules } from './workflow-settings'

// Another field decides about this one.
const condition = z.exactOptional(
  z.object({ fieldId: id, equals: z.union([z.boolean(), z.string()]) }),
)
const conditionValues = z.exactOptional(
  z.record(id, z.union([z.boolean(), z.string()])),
)
const formParts = {
  readOnly: z.boolean(),
  requiredWhen: condition,
  visibleWhen: condition,
  readOnlyWhen: condition,
}
type ServerField = FormField & { readOnly: boolean } & Pick<
    Schemas['RecordForm']['fields'][number],
    'requiredWhen' | 'visibleWhen' | 'readOnlyWhen'
  >
const formField: z.ZodMiniType<ServerField> = z
  .object({ ...fieldParts, ...formParts })
  .check(z.refine(acceptsFormat))
const detailTab: z.ZodMiniType<
  Pick<Schemas['RecordDetailLayout']['tabs'][number], 'id' | 'name' | 'groups'>
> = z.object({
  id,
  name: z.string(),
  groups: z.array(z.object({ id, name: z.string(), fieldIds: z.array(id) })),
})
const lifecycleActions: z.ZodMiniType<
  NonNullable<Schemas['RecordForm']['lifecycleActions']>
> = z.array(z.enum(lifecycleGrants)).check(z.refine(distinct))
export const recordForm = z.object({
  typeId: id,
  recordRevision,
  fields: z.array(formField),
  conditionValues,
  canAssignRoles: z.boolean(),
  // Always supplied on detail forms for member sessions.
  followed: z.boolean(),
  followerCount: z.int().check(z.nonnegative()),
  lifecycleActions,
  detailLayout: z.exactOptional(z.object({ tabs: z.array(detailTab) })),
})

type RoleMode = Schemas['RoleAppearancePolicies'][string]['mode']
// The form of an item that does not exist yet.
export const createForm: z.ZodMiniType<
  Pick<
    Schemas['RecordForm'],
    | 'configRevision'
    | 'conditionValues'
    | 'canAssignRoles'
    | 'requiredRoleIds'
    | 'workflows'
    | 'defaultWorkflowId'
    | 'workflowSelectionRules'
    | 'businessLine'
  > &
    Roles & {
      roleDefaultRules?: { roleId: string }[]
      roleAppearancePolicies?: Record<string, { mode: RoleMode }>
      fields: (ServerField & { defaultValue?: Schemas['FieldValue'] })[]
      crossSpaceFields?: Pick<
        Schemas['RecordCrossSpaceField'],
        'name' | 'required'
      >[]
    }
> = z.object({
  configRevision: z.int().check(z.positive()),
  conditionValues,
  fields: z.array(
    z
      .object({
        ...fieldParts,
        ...formParts,
        defaultValue: z.exactOptional(fieldValue),
      })
      .check(z.refine(acceptsFormat)),
  ),
  crossSpaceFields: z.exactOptional(
    z.array(z.object({ name: z.string(), required: z.boolean() })),
  ),
  workflows: z.exactOptional(
    z.array(z.object({ id, name: z.string().check(z.minLength(1)) })),
  ),
  defaultWorkflowId: z.exactOptional(id),
  workflowSelectionRules: selectionRules(false),
  businessLine: z.exactOptional(
    z
      .object({
        createMode: z.enum(['optional', 'required', 'hidden']),
        directoryRevision,
        options: z
          .array(businessLine)
          .check(
            z.refine(
              (lines) =>
                distinct(lines.map((line) => line.id)) &&
                lines.every((line) => line.effectiveActive),
            ),
          ),
        defaultBusinessLineId: z.exactOptional(id),
        effectiveDefaultRoutingKey: z.exactOptional(id),
        effectiveDefaultAncestorRoutingKeys: z.exactOptional(
          z.array(id).check(z.maxLength(31), z.refine(distinct)),
        ),
        defaultIssue: z.exactOptional(
          z.enum([
            'business_line_default_unavailable',
            'business_line_default_ambiguous',
          ]),
        ),
        requiredWhen: condition,
      })
      .check(
        z.refine(
          (form) =>
            (form.createMode === 'optional' ||
              form.requiredWhen === undefined) &&
            (form.createMode !== 'hidden' ||
              (form.options.length === 0 &&
                form.defaultBusinessLineId === undefined)) &&
            (form.defaultBusinessLineId === undefined ||
              form.options.some(
                (line) => line.id === form.defaultBusinessLineId,
              )),
        ),
      ),
  ),
  canAssignRoles: z.boolean(),
  roleDefinitions,
  requiredRoleIds: z.array(id),
  roleDefaultRules: z.exactOptional(z.array(z.object({ roleId: id }))),
  roleAppearancePolicies: z.exactOptional(
    z.record(
      id,
      z.object({ mode: z.enum(['always', 'manual', 'conditional']) }),
    ),
  ),
})

export const newRecord: z.ZodMiniType<
  Pick<
    Body<'createRecord'>,
    | 'typeId'
    | 'expectedConfigRevision'
    | 'expectedBusinessLineDirectoryRevision'
    | 'businessLineId'
    | 'skipBusinessLineDefault'
    | 'title'
    | 'values'
    | 'schedule'
    | 'assigneeIds'
    | 'roleAssignments'
  >
> = z
  .strictObject({
    typeId: id,
    expectedConfigRevision: z.int().check(z.positive()),
    expectedBusinessLineDirectoryRevision: z.exactOptional(directoryRevision),
    businessLineId: z.exactOptional(id),
    skipBusinessLineDefault: z.exactOptional(z.boolean()),
    title: changedTitle,
    values: z.exactOptional(changedValues),
    schedule: z.exactOptional(schedule),
    assigneeIds: z.exactOptional(owners),
    roleAssignments,
  })
  .check(
    z.refine(
      (body) =>
        body.skipBusinessLineDefault !== true ||
        body.businessLineId === undefined,
    ),
  )
