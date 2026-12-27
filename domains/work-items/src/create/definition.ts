import type { CalendarDate } from '@aster/ui'
import type { NewRecord, RecordCreateForm, RecordType } from '../record/api'
import {
  describeField,
  taskFields,
  toRecordChange,
  type TaskFieldNames,
} from '../record/definition'
import { fieldPrefix, task } from '../record/names'
import { rulesOn } from '../record/conditions'
import { lineChange, type LineChoice } from './lines'
import { roleField } from '../record/roles'
import type { WorkItemField, WorkItemValue } from '../types'
import { datesValue, textOf, type FieldValues } from '../values'

type FormField = RecordCreateForm['fields'][number]

// No ID of a field of the server can meet it, because those have a prefix.
const title = 'title'
// What the server keeps of a title.
const mostTitle = 200
export function titleField(name: string): WorkItemField {
  return {
    id: title,
    name,
    type: { kind: 'text', format: 'line', most: mostTitle },
    required: true,
  }
}

// What the server compares with a condition: a yes or no, or the option.
function conditionValue(value: WorkItemValue | undefined) {
  switch (value?.kind) {
    case 'flag':
      return value.on
    case 'ids':
      return value.ids[0]
    case 'text':
    case 'dates':
    case 'files':
    case undefined:
      return undefined
  }
}

// Which roles somebody can fill at once. Whether a new item has one of the others depends on
// its values, so people choose those later.
function rolesOf({
  canAssignRoles,
  roleDefinitions = [],
  requiredRoleIds,
  roleDefaultRules = [],
  roleAppearancePolicies = {},
}: RecordCreateForm) {
  const policies = new Map(Object.entries(roleAppearancePolicies))
  const always = (id: string) =>
    (policies.get(id)?.mode ?? 'always') === 'always'
  const found = new Set(roleDefaultRules.map(({ roleId }) => roleId))
  const needed = requiredRoleIds.filter((id) => always(id) && !found.has(id))
  const open = canAssignRoles
    ? roleDefinitions.filter(({ id }) => always(id))
    : []
  return {
    open,
    needed,
    // Without the right to choose, this person does not even see which roles there are.
    lacking: needed.some((id) => !open.some((role) => role.id === id)),
  }
}

// The form of a new item: its fields, and what the project suggests for them.
export function describeCreateForm(
  form: RecordCreateForm,
  type: RecordType,
  names: TaskFieldNames,
) {
  const suggested = new Map<string, WorkItemValue>()
  const known: { readonly field: FormField; readonly shown: WorkItemField }[] =
    []
  // The page cannot show them, or this person may not write them.
  const closed: FormField[] = []
  const values = Object.fromEntries(
    form.fields.flatMap(({ id, defaultValue }) =>
      defaultValue === undefined ? [] : [[id, defaultValue]],
    ),
  )
  for (const field of form.fields) {
    if (field.kind === 'formula') continue
    const described = field.readOnly
      ? undefined
      : describeField(field, type, { values })
    if (described) {
      const { shown, value } = described
      known.push({ field, shown })
      if (value) suggested.set(shown.id, value)
    } else if (field.defaultValue === undefined) closed.push(field)
  }
  const { crossSpaceFields = [], businessLine: line } = form
  const kept = new Map(Object.entries(form.conditionValues ?? {}))
  const roles = rolesOf(form)
  const rulesIn = (current: FieldValues) =>
    rulesOn((fieldId) =>
      // A condition can also name a field that nobody can change here.
      known.some(({ field }) => field.id === fieldId)
        ? conditionValue(current.get(fieldPrefix + fieldId))
        : kept.get(fieldId),
    )
  return {
    suggested,
    // The calendar supplies an edit. The project's suggestion stays the comparison value.
    startOn: (day: CalendarDate) => {
      const id = type.isTask
        ? task.schedule
        : known.find(
            ({ field }) =>
              field.id === type.overallSchedule?.dateRangeFieldId &&
              field.kind === 'date_range',
          )?.shown.id
      if (id !== undefined)
        return { id, value: datesValue({ start: day, end: day }) }
      return
    },
    // One field can be required, hidden or closed because of what another one holds.
    fieldsFor: (current: FieldValues): readonly WorkItemField[] => {
      const rules = rulesIn(current)
      return [
        ...known
          .filter(({ field }) => !rules.hidden(field))
          .map(({ field, shown }) => ({
            ...shown,
            required: rules.needed(field),
            readOnly: rules.locked(field),
          })),
        ...(type.isTask ? taskFields(names, false) : []),
        ...roles.open.map((role) =>
          roleField(role, {
            readOnly: false,
            required: roles.needed.includes(role.id),
          }),
        ),
      ]
    },
    // What the project asks for and nobody can enter here.
    missingFor: (current: FieldValues): readonly string[] => {
      const rules = rulesIn(current)
      const shut = known.filter(
        ({ field, shown }) => rules.locked(field) && !current.has(shown.id),
      )
      return [
        ...[...closed, ...shut.map(({ field }) => field)]
          .filter((field) => rules.needed(field) && !rules.hidden(field))
          .map(({ name }) => name),
        ...crossSpaceFields
          .filter(({ required }) => required)
          .map(({ name }) => name),
      ]
    },
    lacksRole: roles.lacking,
    needsBusinessLine: (current: FieldValues) =>
      line !== undefined &&
      (line.createMode === 'required' ||
        rulesIn(current).met(line.requiredWhen)),
  }
}

// The request for a new item. `undefined`: a range of dates lacks one of its days.
export function toNewRecord(
  {
    configRevision,
    fields,
    roleDefinitions = [],
    businessLine,
  }: RecordCreateForm,
  type: RecordType,
  // Only what differs from the suggestions. The project fills in the rest.
  changed: FieldValues,
  line?: LineChoice,
): NewRecord | undefined {
  const change = toRecordChange(
    { record: { status: '', roleDefinitions }, fields },
    type,
    { values: changed },
  )
  if (change === undefined || change === 'moved') return
  const { values, schedule, assigneeIds, roleAssignments } = change
  return {
    typeId: type.id,
    configRevision,
    title: textOf({ values: changed }, title),
    change: {
      ...lineChange(businessLine, line),
      ...(values && { values }),
      ...(schedule && { schedule }),
      ...(assigneeIds && { assigneeIds }),
      ...(roleAssignments && { roleAssignments }),
    },
  }
}
