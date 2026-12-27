import type { Message } from '@aster/i18n/work-items'
import type { IconName } from '@aster/ui/icons'
import type { WorkItemFieldType, WorkItemValue } from '../types'
import type {
  RecordDetail,
  RecordEvent,
  RecordSchedule,
  RecordType,
} from './api'
import { fieldReader, scheduleValues, statusesIn } from './definition'
import { lifecycle } from './lifecycle'
import { idsValue, textValue } from '../values'

// One line of the history: a value that changed, or something that happened.
export type RecordStep =
  | {
      // The name of the field, or the text for a part that every item has.
      readonly name: { readonly field: string } | { readonly part: Message }
      readonly icon: IconName
      readonly value?: {
        readonly type: WorkItemFieldType
        readonly before: WorkItemValue | undefined
        readonly after: WorkItemValue | undefined
      }
    }
  | { readonly text: Message; readonly icon: IconName }

const happened = new Map<string, { text: Message; icon: IconName }>([
  [
    'work_item.type_changed',
    { text: 'historyTypeChanged', icon: lifecycle.changeType.icon },
  ],
  ['work_item.created', { text: 'historyCreated', icon: 'Plus' }],
  [
    'work_item.archived',
    { text: 'historyArchived', icon: lifecycle.archive.icon },
  ],
  [
    'work_item.restored',
    { text: 'historyRestored', icon: lifecycle.unarchive.icon },
  ],
  [
    'work_item.deleted',
    { text: 'historyDeleted', icon: lifecycle.delete.icon },
  ],
  [
    'work_item.recovered',
    { text: 'historyRecovered', icon: lifecycle.recover.icon },
  ],
  ['work_item.frozen', { text: 'historyFrozen', icon: lifecycle.freeze.icon }],
  [
    'work_item.unfrozen',
    { text: 'historyUnfrozen', icon: lifecycle.unfreeze.icon },
  ],
  [
    'work_item.terminated',
    { text: 'historyTerminated', icon: lifecycle.terminate.icon },
  ],
  [
    'work_item.resumed',
    { text: 'historyResumed', icon: lifecycle.resume.icon },
  ],
  ['work_item.linked', { text: 'historyLinked', icon: 'Link' }],
  ['work_item.cross_space_linked', { text: 'historyLinked', icon: 'Link' }],
  ['work_item.unlinked', { text: 'historyUnlinked', icon: 'Link' }],
  ['work_item.cross_space_unlinked', { text: 'historyUnlinked', icon: 'Link' }],
  [
    'work_item.comment_deleted',
    { text: 'historyCommentDeleted', icon: 'Minus' },
  ],
  ['work_item.node_confirmed', { text: 'historyConfirmed', icon: 'Check' }],
  ['work_item.node_completed', { text: 'historyCompleted', icon: 'Check' }],
  ['work_item.node_returned', { text: 'historyReturned', icon: 'RefreshCw' }],
])

// The feed shows the comments themselves, and the start of a node follows from
// the end of the one before.
const silent = new Set([
  'work_item.comment_created',
  'work_item.comment_updated',
  'work_item.comment_mentioned',
  'work_item.node_activated',
])

function idsIn(value: unknown) {
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : []
}
function textIn(value: unknown) {
  return typeof value === 'string' ? value : ''
}
function idIn(value: unknown) {
  const id = textIn(value)
  return id === '' ? undefined : idsValue([id])
}
// The contract leaves the parts of an event open.
function scheduleIn(value: unknown): RecordSchedule {
  const parts = new Map(
    typeof value === 'object' && value !== null ? Object.entries(value) : [],
  )
  const [startDate, dueDate] = [
    textIn(parts.get('startDate')),
    textIn(parts.get('dueDate')),
  ]
  const estimateMinutes: unknown = parts.get('estimateMinutes')
  return {
    ...(startDate !== '' && { startDate }),
    ...(dueDate !== '' && { dueDate }),
    ...(typeof estimateMinutes === 'number' && { estimateMinutes }),
  }
}
function scheduleOf(value: unknown) {
  try {
    return scheduleValues(scheduleIn(value))
  } catch {
    // No day of the calendar.
    return { dates: undefined, estimate: undefined }
  }
}
// The change of a part that every item has. Without both values only its name is left.
function changed(
  type: WorkItemFieldType,
  before: WorkItemValue | undefined,
  after: WorkItemValue | undefined,
) {
  return before || after ? { value: { type, before, after } } : {}
}

function same(first: unknown, second: unknown) {
  return JSON.stringify(first) === JSON.stringify(second)
}

function scheduleSteps(data: RecordEvent['data']): RecordStep[] {
  const before = scheduleOf(data.previousSchedule)
  const after = scheduleOf(data.schedule)
  const parts: RecordStep[] = [
    {
      name: { part: 'gridSchedule' },
      icon: 'Calendar',
      value: {
        type: { kind: 'dateRange' },
        before: before.dates,
        after: after.dates,
      },
    },
    {
      name: { part: 'gridEstimate' },
      icon: 'Hash',
      value: {
        type: { kind: 'number', unit: 'hours' },
        before: before.estimate,
        after: after.estimate,
      },
    },
  ]
  return parts.filter(
    (step) => 'value' in step && !same(step.value.before, step.value.after),
  )
}

function roleSteps(
  { roleIds }: RecordEvent['data'],
  { record: { roleDefinitions = [] } }: RecordDetail,
): RecordStep[] {
  const changed = new Set(idsIn(roleIds))
  return roleDefinitions
    .filter(({ id }) => changed.has(id))
    .map(({ name }) => ({ name: { field: name }, icon: 'User' }))
}

// What an event of the server means to a reader. The definition of the type has the
// present fields, so a value of a field that is gone or got another kind is left out.
export function stepsOf(
  { type: event, data, changes = [] }: RecordEvent,
  detail: RecordDetail,
  type: RecordType,
): RecordStep[] {
  if (silent.has(event)) return []
  const steps: RecordStep[] = []
  if (event === 'work_item.status_changed')
    steps.push({
      name: { part: 'gridStatus' },
      icon: 'CircleCheck',
      ...changed(
        {
          kind: 'options',
          multiple: false,
          options: statusesIn(detail.record, type, detail.publishedWorkflow),
        },
        idIn(data.previousStatus),
        idIn(data.status),
      ),
    })
  else if (/^(?:work_item|task)\.assignees_changed$/.test(event))
    steps.push({
      name: { part: 'gridOwner' },
      icon: 'User',
      ...changed(
        { kind: 'person', multiple: true },
        idsValue(idsIn(data.previousAssigneeIds)),
        idsValue(idsIn(data.assigneeIds)),
      ),
    })
  else if (event === 'work_item.roles_changed')
    // The server does not say who had the role before.
    steps.push(...roleSteps(data, detail))
  else if (event === 'work_item.schedule_changed')
    steps.push(...scheduleSteps(data))
  for (const { field, fieldId, before, after } of changes) {
    if (field === 'title')
      steps.push({
        name: { part: 'gridTitle' },
        icon: 'Pencil',
        value: {
          type: { kind: 'text', format: 'line' },
          before: textValue(textIn(before)),
          after: textValue(textIn(after)),
        },
      })
    else if (field === 'value') {
      const known = detail.fields.find(({ id }) => id === fieldId)
      if (!known) continue
      const value = fieldReader(known, type)(before, after)
      steps.push({
        name: { field: known.name },
        icon: 'Pencil',
        ...(value && { value }),
      })
    }
  }
  const text = happened.get(event)
  if (text) return [text, ...steps]
  return steps.length > 0 ? steps : [{ text: 'historyOther', icon: 'Pencil' }]
}

// Puts lists that come in pages, the newest page first, into one order of time. Each list
// has the oldest item first. `from` is the time up to which a list with more pages was read.
// Nothing from before it is shown, because that list could have something there as well.
// A list that was read without a single item could have one at any time, so its `from` is
// `Infinity`. `behind` is the list to read next.
export function mergeByTime<Item>(
  lists: readonly {
    readonly items: readonly { readonly at: number; readonly item: Item }[]
    readonly from: number | undefined
  }[],
) {
  const start = Math.max(...lists.map(({ from }) => from ?? -Infinity))
  const behind = lists.findIndex(({ from }) => from === start)
  return {
    // The sort is stable, so items of one moment keep the order of their list.
    items: lists
      .flatMap(({ items }) => items)
      .filter(({ at }) => at >= start)
      .toSorted((first, second) => first.at - second.at)
      .map(({ item }) => item),
    behind: behind === -1 ? undefined : behind,
  }
}
