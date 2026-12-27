import {
  formatCalendarDate,
  optionHue,
  parseCalendarDate as day,
} from '@aster/ui'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemField,
  WorkItemFieldType,
  WorkItemSchema,
  WorkItemStatus,
  WorkItemStepForm,
  WorkItemValue,
} from '../types'
import { hoursOf } from '../fields/numbers'
import type { ItemLayout } from '../layout'
import {
  datesOf,
  datesValue,
  filesValue,
  idsOf,
  idsValue,
  textValue,
  withFile,
} from '../values'
import type {
  RecordChange,
  RecordDetail,
  RecordField,
  RecordRow,
  RecordSchedule,
  RecordSnapshot,
  RecordType,
} from './api'
import { rulesOn } from './conditions'
import { statusHue } from './hues'
import { assignmentsAfter, roleField, roleValues } from './roles'
import { itemAccess } from './access'

export type RecordItem = Omit<WorkItem, 'type'>

// The parts that every task has beside the fields of its type. No ID of the
// server has a slash, so neither these nor the prefix can meet one.
export const task = {
  owner: 'task/owner',
  schedule: 'task/schedule',
  estimate: 'task/estimate',
} as const
export type TaskFieldNames = Readonly<Record<keyof typeof task, string>>
export const fieldPrefix = 'field/'
function idOf(field: string | undefined) {
  return field === undefined ? undefined : fieldPrefix + field
}

// A number without an exponent, digit for digit as the server sent it.
export function decimalText(value: number) {
  const [digits = '', power] = String(value).split('e')
  if (power === undefined) return digits
  const [whole = '', part = ''] = digits.replace('-', '').split('.')
  const point = whole.length + Number(power)
  const all = whole + part
  const text =
    point <= 0
      ? '0.' + '0'.repeat(-point) + all
      : all.padEnd(point, '0').slice(0, point) +
        (all.length > point ? '.' + all.slice(point) : '')
  return (value < 0 ? '-' : '') + text
}

export function minutesOf(hours: string) {
  return Math.round(Number(hours) * 60)
}

function isIds(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string')
}
function isDays(
  value: unknown,
): value is { readonly startDate: string; readonly endDate: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'startDate' in value &&
    typeof value.startDate === 'string' &&
    'endDate' in value &&
    typeof value.endDate === 'string'
  )
}

// A field in the form of a step has no rights of its own.
type StepField = Omit<RecordField, 'readOnly'>

type Options = NonNullable<RecordField['options']>
type Choices = Extract<WorkItemFieldType, { kind: 'options' }>['options']
// Every row uses the same option tree. Release it with the definition of its field.
const choicesByOptions = new WeakMap<Options, Choices>()
function choicesOf({ options }: StepField): Choices {
  if (!options) return []
  const known = choicesByOptions.get(options)
  if (known) return known
  const byId = new Map(options.map((option) => [option.id, option]))
  const parents = new Set(options.map(({ parentId }) => parentId))
  function selectable(option: Options[number]) {
    if (parents.has(option.id)) return false
    // Only a leaf with an enabled path to the root in at most five levels can be added.
    let current: Options[number] | undefined = option
    for (let level = 0; level < 5; level++) {
      if (!current || current.disabled === true) return false
      if (current.parentId === undefined) return true
      current = byId.get(current.parentId)
    }
    return false
  }
  const choices: Choices = options.map((option) => ({
    id: option.id,
    label: option.label,
    hue: optionHue(option.color) ?? 'gray',
    ...(!selectable(option) && { disabled: true }),
  }))
  choicesByOptions.set(options, choices)
  return choices
}

type Kind = {
  readonly type: WorkItemFieldType
  readonly read: (value: unknown) => WorkItemValue | undefined
}

function wrong(): never {
  throw new Error('RECORD_VALUE')
}
const read = {
  text: (raw) => (typeof raw === 'string' ? textValue(raw) : wrong()),
  number: (raw) =>
    typeof raw === 'number' ? textValue(decimalText(raw)) : wrong(),
  hours: (raw) =>
    typeof raw === 'number' ? textValue(String(hoursOf(raw))) : wrong(),
  date: (raw) =>
    typeof raw === 'string' ? datesValue({ start: day(raw) }) : wrong(),
  dates: (raw) =>
    isDays(raw)
      ? datesValue({ start: day(raw.startDate), end: day(raw.endDate) })
      : wrong(),
  flag: (raw) =>
    typeof raw === 'boolean' ? { kind: 'flag', on: raw } : wrong(),
  id: (raw) => (typeof raw === 'string' ? idsValue([raw]) : wrong()),
  ids: (raw) => (isIds(raw) ? idsValue(raw) : wrong()),
  files: (raw) => (isIds(raw) ? filesValue(raw) : wrong()),
} as const satisfies Record<string, Kind['read']>

// Without a result the server hides what the formula depends on.
function formulaKind({ formula, numberFormat }: StepField): Kind | undefined {
  switch (formula?.resultKind) {
    // Its numbers come as exact decimals.
    case 'number':
      return {
        type: { kind: 'number', ...(numberFormat && { numberFormat }) },
        read: read.text,
      }
    case 'text':
      return { type: { kind: 'text', format: 'line' }, read: read.text }
    case 'date':
      return { type: { kind: 'date' }, read: read.date }
    case 'boolean':
      return { type: { kind: 'flag' }, read: read.flag }
    case undefined:
      return undefined
  }
}

// `undefined`: the page has no such field yet.
function kindOf(
  field: StepField,
  estimate: boolean,
  value: unknown,
): Kind | undefined {
  const { kind } = field
  switch (kind) {
    case 'text': {
      // A field of one line would lose the breaks.
      const lines = typeof value === 'string' && /[\r\n]/.test(value)
      return {
        type: { kind, format: lines ? 'paragraphs' : 'line' },
        read: read.text,
      }
    }
    case 'url':
      return { type: { kind: 'text', format: 'link' }, read: read.text }
    case 'number': {
      const { numberFormat } = field
      return {
        type: {
          kind,
          ...(estimate && { unit: 'hours' }),
          ...(numberFormat && { numberFormat }),
        },
        read: estimate ? read.hours : read.number,
      }
    }
    case 'percentage':
      return { type: { kind: 'number', unit: 'percent' }, read: read.number }
    case 'select':
    case 'multi_select':
      return {
        type: {
          kind: 'options',
          multiple: kind === 'multi_select',
          options: choicesOf(field),
        },
        read: kind === 'multi_select' ? read.ids : read.id,
      }
    case 'member':
      return { type: { kind: 'person', multiple: false }, read: read.id }
    case 'multi_member':
      return { type: { kind: 'person', multiple: true }, read: read.ids }
    case 'boolean':
      return { type: { kind: 'flag' }, read: read.flag }
    case 'date':
      return { type: { kind }, read: read.date }
    case 'date_range':
      return { type: { kind: 'dateRange' }, read: read.dates }
    case 'formula':
      return formulaKind(field)
    case 'rich_text':
      return { type: { kind: 'text', format: 'formatted' }, read: read.text }
    case 'tags':
      return { type: { kind }, read: read.ids }
    case 'attachment':
      return { type: { kind: 'files' }, read: read.files }
    case 'compound':
      return undefined
  }
}

export function taskFields(
  names: TaskFieldNames,
  readOnly: boolean,
): WorkItemField[] {
  return [
    {
      id: task.owner,
      name: names.owner,
      type: { kind: 'person', multiple: true },
      readOnly,
    },
    {
      id: task.schedule,
      name: names.schedule,
      type: { kind: 'dateRange', open: true },
      readOnly,
    },
    {
      id: task.estimate,
      name: names.estimate,
      type: { kind: 'number', unit: 'hours' },
      readOnly,
    },
  ]
}
export function scheduleValues({
  startDate,
  dueDate,
  estimateMinutes,
}: RecordSchedule) {
  return {
    dates: datesValue({
      start: startDate === undefined ? undefined : day(startDate),
      end: dueDate === undefined ? undefined : day(dueDate),
    }),
    estimate:
      estimateMinutes === undefined
        ? undefined
        : textValue(String(hoursOf(estimateMinutes))),
  }
}
function taskValues({ assigneeIds, schedule = {} }: RecordSnapshot) {
  const { dates, estimate } = scheduleValues(schedule)
  return [
    [task.owner, idsValue(assigneeIds)],
    [task.schedule, dates],
    [task.estimate, estimate],
  ] as const
}

export function statusOptions({
  workflow,
}: Pick<RecordType, 'workflow'>): WorkItemStatus[] {
  return (workflow?.statuses ?? []).map(({ id, name, category, color }) => ({
    id,
    label: name,
    hue: statusHue(color, category),
    done: category === 'done',
  }))
}

// The workflow that an item keeps has no colors. They come from what the project
// published last, so an item looks the same here as in its list.
export function statusesIn(
  {
    workflow,
    workflowId,
    status,
    statusColor,
  }: Pick<RecordSnapshot, 'workflow' | 'workflowId' | 'status' | 'statusColor'>,
  type: Pick<RecordType, 'workflow'>,
  published?: RecordDetail['publishedWorkflow'],
): WorkItemStatus[] {
  if (!workflow) return []
  const latest =
    workflowId === undefined
      ? type.workflow
      : published?.id === workflowId
        ? published
        : undefined
  const colors = new Map(latest?.statuses.map(({ id, color }) => [id, color]))
  if (statusColor !== undefined)
    colors.set(status, optionHue(statusColor ?? undefined))
  return statusOptions({
    workflow: {
      ...workflow,
      statuses: workflow.statuses.map(({ id, name, category }) => {
        const color = colors.get(id)
        return { id, name, category, ...(color !== undefined && { color }) }
      }),
    },
  })
}

export function isEstimate({ overallSchedule }: RecordType, { id }: StepField) {
  return overallSchedule?.estimateFieldId === id
}

export function describeField(
  field: StepField,
  type: RecordType,
  { values }: Pick<RecordSnapshot, 'values'>,
) {
  const raw = new Map(Object.entries(values)).get(field.id)
  const kind = kindOf(field, isEstimate(type, field), raw)
  if (!kind) return
  const shown: WorkItemField = {
    id: fieldPrefix + field.id,
    name: field.name,
    type: kind.type,
    required: field.required,
  }
  return { shown, value: raw === undefined ? undefined : kind.read(raw) }
}

function formTo(
  status: string,
  record: Pick<RecordSnapshot, 'status' | 'flowTransitions'>,
) {
  return record.flowTransitions?.find(
    ({ from, to }) => from === record.status && to === status,
  )?.form
}

// Without a field that the page can show there is nothing to ask for.
export function stepForm(
  status: string,
  record: RecordSnapshot,
  type: RecordType,
): WorkItemStepForm | undefined {
  const form = formTo(status, record)
  const values = new Map<string, WorkItemValue>()
  const fields = (form?.fields ?? []).flatMap((field) => {
    const described = describeField(field, type, record)
    if (!described || field.kind === 'formula') return []
    const { shown, value } = described
    if (value) values.set(shown.id, value)
    return [shown]
  })
  return form && fields.length > 0
    ? { from: record.status, name: form.name, fields, values }
    : undefined
}

// The present status, and the ones that the workflow allows after it.
function statusesOf(
  record: RecordSnapshot,
  type: RecordType,
  published: RecordDetail['publishedWorkflow'],
): WorkItemStatus[] {
  const next = new Set(
    record.workflow?.transitions.flatMap(({ from, to }) =>
      from === record.status ? [to] : [],
    ),
  )
  return statusesIn(record, type, published)
    .filter(({ id }) => id === record.status || next.has(id))
    .map((status) => ({
      ...status,
      form:
        status.id === record.status
          ? undefined
          : stepForm(status.id, record, type),
    }))
}

// What conditions compare. The item itself is newer than what came with its form, but it
// tells nothing about a field that is not in there.
function storedValues(
  ids: readonly string[],
  { values }: Pick<RecordSnapshot, 'values'>,
  others: RecordDetail['conditionValues'] = {},
) {
  const inForm = new Set(ids)
  const own = new Map(Object.entries(values))
  const rest = new Map(Object.entries(others))
  return (id: string) => {
    if (!inForm.has(id)) return rest.get(id)
    const value = own.get(id)
    return typeof value === 'boolean' || typeof value === 'string'
      ? value
      : undefined
  }
}

// How the page shows a record: its fields, its values and its statuses.
export function describeRecord(
  {
    record,
    fields,
    conditionValues,
    canAssignRoles,
    layout,
    publishedWorkflow,
  }: RecordDetail,
  type: RecordType,
  names: TaskFieldNames,
  // This person may not change anything in the project.
  viewer: boolean,
) {
  const readOnly = !itemAccess(record, viewer).edit
  const values = new Map<string, WorkItemValue>()
  const shown = type.isTask ? taskFields(names, readOnly) : []
  if (type.isTask)
    for (const [id, value] of taskValues(record))
      if (value) values.set(id, value)
  const { roleDefinitions: roles = [], roleAssignments } = record
  for (const role of roles)
    shown.push(roleField(role, { readOnly: readOnly || !canAssignRoles }))
  for (const [id, value] of roleValues(roles, roleAssignments))
    values.set(id, value)
  const rules = rulesOn(
    storedValues(
      fields.map(({ id }) => id),
      record,
      conditionValues,
    ),
  )
  for (const field of fields) {
    const described = rules.hidden(field)
      ? undefined
      : describeField(field, type, record)
    if (!described) continue
    const { value } = described
    shown.push({
      ...described.shown,
      required: rules.needed(field),
      readOnly:
        readOnly ||
        field.readOnly ||
        field.kind === 'formula' ||
        rules.locked(field),
    })
    if (value) values.set(described.shown.id, value)
  }
  const statuses = statusesOf(record, type, publishedWorkflow)
  const item: RecordItem = {
    id: record.id,
    key: record.displayCode ?? '',
    title: record.title,
    status: record.status,
    values,
  }
  return {
    item,
    fields: shown,
    layout: layout?.map(({ id, name, groups }): ItemLayout[number] => ({
      id,
      name,
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        fields: group.fieldIds.map((fieldId) => fieldPrefix + fieldId),
      })),
    })),
    statuses,
    readOnly: {
      title: readOnly,
      status: readOnly || record.hasNodeFlow === true || statuses.length < 2,
    },
  }
}

// Reads two values of a field that the history kept. `undefined`: the page cannot show
// them, or the field had another kind then.
export function fieldReader(field: RecordField, type: RecordType) {
  return (before: unknown, after: unknown) => {
    const kind = kindOf(field, isEstimate(type, field), after)
    if (!kind) return
    const value = (raw: unknown) => (raw === null ? undefined : kind.read(raw))
    try {
      return { type: kind.type, before: value(before), after: value(after) }
    } catch {
      return
    }
  }
}

export function applyPatch(
  item: RecordItem,
  { title, status, values, files }: WorkItemChange['patch'],
): RecordItem {
  const next = new Map(item.values)
  for (const [id, value] of values ?? [])
    if (value) next.set(id, value)
    else next.delete(id)
  // A new file is among those on their way until the server has it.
  if (files?.change === 'remove') {
    const rest = withFile(next.get(files.field), files)
    if (rest) next.set(files.field, rest)
    else next.delete(files.field)
  }
  return {
    ...item,
    title: title ?? item.title,
    status: status ?? item.status,
    values: next,
  }
}

// What a person takes in at a glance on a card: who, when and which.
const glances: ReadonlySet<WorkItemField['type']['kind']> = new Set([
  'person',
  'options',
  'date',
  'dateRange',
])
const cardFields = 4

// How a list shows the items of a type.
export function describeType(
  type: RecordType,
  names: TaskFieldNames,
  // This person may not change anything in the project.
  readOnly: boolean,
): Pick<WorkItemSchema, 'fields' | 'statuses' | 'roles' | 'card'> {
  const { overallSchedule: overall } = type
  const own = type.fields.flatMap((field): WorkItemField[] => {
    const kind = kindOf(field, isEstimate(type, field), undefined)
    return kind
      ? [
          {
            id: fieldPrefix + field.id,
            name: field.name,
            type: kind.type,
            required: field.required,
            readOnly: readOnly || field.kind === 'formula',
          },
        ]
      : []
  })
  return {
    statuses: statusOptions(type),
    fields: [...(type.isTask ? taskFields(names, readOnly) : []), ...own],
    roles: {
      owner: type.isTask ? task.owner : undefined,
      schedule: type.isTask ? task.schedule : idOf(overall?.dateRangeFieldId),
      estimate: type.isTask ? task.estimate : idOf(overall?.estimateFieldId),
    },
    card: own
      .filter(
        ({ id, type: { kind } }) =>
          glances.has(kind) && id !== idOf(overall?.dateRangeFieldId),
      )
      .slice(0, cardFields)
      .map(({ id }) => id),
  }
}

// The item can still use a workflow that its type no longer has.
export function rowStatus(row: RecordRow): WorkItemStatus {
  return {
    id: row.status,
    label: row.statusName,
    hue: statusHue(row.statusColor, row.statusCategory),
    done: row.statusCategory === 'done',
  }
}

// A row of a list as an item.
export function describeRow(row: RecordRow, type: RecordType): RecordItem {
  const values = new Map<string, WorkItemValue>()
  if (type.isTask)
    for (const [id, value] of taskValues(row)) if (value) values.set(id, value)
  for (const field of type.fields) {
    const described = describeField(field, type, row)
    if (described?.value) values.set(described.shown.id, described.value)
  }
  return {
    id: row.id,
    key: row.displayCode ?? '',
    title: row.title,
    status: row.status,
    ...(row.freeze !== undefined && { frozen: true }),
    ...(row.termination !== undefined && { terminated: true }),
    values,
    readOnly: !row.actions.update || !itemAccess(row, false).edit,
  }
}

// What the server gets for a value of a field.
function rawValue(
  field: StepField,
  estimate: boolean,
  value: WorkItemValue | undefined,
) {
  if (value === undefined) return null
  switch (value.kind) {
    case 'text':
      if (field.kind !== 'number' && field.kind !== 'percentage')
        return value.text
      return estimate ? minutesOf(value.text) : Number(value.text)
    case 'ids':
      return field.kind === 'select' || field.kind === 'member'
        ? (value.ids[0] ?? null)
        : [...value.ids]
    case 'files':
      return [...value.ids]
    case 'flag':
      return value.on
    case 'dates': {
      const { start, end } = value
      if (field.kind === 'date') return start ? formatCalendarDate(start) : null
      // Both days, or none.
      return start && end
        ? {
            startDate: formatCalendarDate(start),
            endDate: formatCalendarDate(end),
          }
        : undefined
    }
  }
}

// The request for a change. `moved`: the values belong to a step that is no longer there.
// `undefined`: a range of dates lacks one of its days.
export function toRecordChange(
  {
    record,
    fields,
  }: {
    readonly record: Pick<
      RecordSnapshot,
      | 'status'
      | 'schedule'
      | 'flowTransitions'
      | 'roleDefinitions'
      | 'roleAssignments'
    > &
      Partial<Pick<RecordSnapshot, 'values'>>
    readonly fields: readonly StepField[]
  },
  type: RecordType,
  { title, status, from, values: written, files }: WorkItemChange['patch'],
): RecordChange | 'moved' | undefined {
  const change: RecordChange = {}
  const values = new Map(written)
  if (files) {
    const now = new Map(Object.entries(record.values ?? {}))
    const ids = now.get(files.field.slice(fieldPrefix.length)) ?? []
    values.set(files.field, withFile(read.files(ids), files))
  }
  if (title !== undefined) change.title = title
  if (status !== undefined) change.status = status
  const form =
    status === undefined || from !== record.status
      ? undefined
      : formTo(status, record)
  if (from !== undefined && !form) return 'moved'
  const known: readonly StepField[] = form?.fields ?? fields
  const raw: NonNullable<RecordChange['values']> = {}
  for (const [id, value] of values) {
    const field = known.find((one) => fieldPrefix + one.id === id)
    if (!field) continue
    const next = rawValue(field, isEstimate(type, field), value)
    if (next === undefined) return undefined
    raw[field.id] = next
  }
  if (Object.keys(raw).length > 0)
    if (form) change.transitionValues = raw
    else change.values = raw
  if (values.has(task.owner))
    change.assigneeIds = [...idsOf({ values }, task.owner)]
  const people = assignmentsAfter(
    record.roleDefinitions ?? [],
    record.roleAssignments,
    values,
  )
  if (people) change.roleAssignments = people
  if (values.has(task.schedule) || values.has(task.estimate)) {
    // The server replaces the schedule as a whole.
    const { startDate, dueDate, estimateMinutes } = record.schedule ?? {}
    const dates = values.has(task.schedule)
      ? datesOf({ values }, task.schedule)
      : {
          start: startDate === undefined ? undefined : day(startDate),
          end: dueDate === undefined ? undefined : day(dueDate),
        }
    const hours = values.get(task.estimate)
    const minutes = values.has(task.estimate)
      ? hours?.kind === 'text'
        ? minutesOf(hours.text)
        : undefined
      : estimateMinutes
    change.schedule = {
      ...(dates.start && { startDate: formatCalendarDate(dates.start) }),
      ...(dates.end && { dueDate: formatCalendarDate(dates.end) }),
      ...(minutes !== undefined && { estimateMinutes: minutes }),
    }
  }
  return change
}
