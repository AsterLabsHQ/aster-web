import type { Flow } from '../../nodes/api'
import { endsWithNext, stepsOf } from '../../nodes/graph'
import { describeForm, tipOf } from '../../nodes/questions'
import type {
  RecordField,
  RecordRow,
  RecordSnapshot,
  RecordType,
} from '../../record/api'
import { statusesIn, statusOptions, stepForm } from '../../record/definition'
import { fieldPrefix } from '../../record/names'
import { allowedStep } from '../../records/rights'
import type { WorkItemField } from '../../types'
import type { FieldValues } from '../../values'
import type { BulkApi } from '../api'
import { nodeChoices, type NodeChoice } from './nodes'
import type { WorkflowProps } from './props'

type Directory = Awaited<ReturnType<BulkApi['workflows']>>['types']
type Workflow = Directory[number]['workflows'][number]

// The query omits the workflow ID. Only skip its detail read if the current
// status and every outgoing edge belong to just one published workflow.
export function workflowFor(row: RecordRow, workflows: readonly Workflow[]) {
  if (row.hasNewWorkflowVersion === true) return
  const candidates = workflows.filter(
    ({ statuses }) =>
      statuses.some(({ id }) => id === row.status) &&
      row.targets.every((target) =>
        statuses.some(({ id }) => id === target.status),
      ),
  )
  return candidates.length === 1 ? candidates[0] : undefined
}

export type Pinned = {
  readonly row: RecordRow
  readonly record?: RecordSnapshot | null
  readonly flow?: Flow
  readonly current?: Workflow
}

type Form = {
  readonly name: string
  readonly fields: readonly WorkItemField[]
  readonly before: FieldValues
  readonly raw: readonly Omit<RecordField, 'readOnly'>[]
  readonly lacking: readonly string[]
}

type Status = {
  readonly kind: 'status'
  readonly key: string
  readonly label: string
  readonly archive: boolean
}
export type Step = (Status | NodeChoice) & {
  readonly row: RecordRow
  readonly form?: Form
  readonly tip?: string | undefined
}
type Actions = Map<string, [Step, ...Step[]]>
type Unchanged =
  'bulkFlowDone' | 'bulkFlowNodeOnly' | 'bulkFlowStatusOnly' | 'bulkFlowDenied'
export type Group = {
  readonly key: string
  readonly typeName: string
  readonly workflow: string | undefined
  readonly rows: RecordRow[]
  readonly actions: Actions
  readonly stays: Unchanged | undefined
  readonly conclusion: boolean
}
type Mode = WorkflowProps['mode']

export function unchanged(row: RecordRow, mode: Mode): Unchanged | undefined {
  if (mode === 'done' && row.statusCategory === 'done') return 'bulkFlowDone'
  if (row.hasNodeFlow === true && mode !== 'node') return 'bulkFlowNodeOnly'
  if (row.hasNodeFlow !== true && mode === 'node') return 'bulkFlowStatusOnly'
  if (
    !row.batchAllowed ||
    !row.actions.batchUpdate ||
    (mode !== 'node' && !row.actions.transition)
  )
    return 'bulkFlowDenied'
  return
}

function nodeSteps(
  { row, record, flow }: Pinned,
  type: RecordType,
  me: string,
) {
  const active = flow ? stepsOf(flow) : []
  return nodeChoices(row.nodeTargets ?? []).flatMap((choice): Step[] => {
    const step = { ...choice, row }
    if (choice.kind !== 'confirm') return [step]
    const current = active.find(({ state }) => state.nodeId === choice.node.id)
    if (!current || !flow || !record) return []
    if (!endsWithNext(current, me)) return [step]
    const tip = tipOf(current)
    if (!choice.hasForm) return [{ ...step, tip }]
    const form = describeForm(flow, current, { record }, type)
    return [{ ...step, tip, form: { ...form, name: choice.node.name } }]
  })
}

// Pinned versions of a workflow can have messages of their own.
export function tipsOf(steps: readonly Step[]) {
  return [...new Set(steps.flatMap((step) => step.tip ?? []))]
}

export function outdated({ row, record, flow }: Pinned) {
  if (record === undefined) return false
  if (
    !record ||
    record.revision !== row.revision ||
    record.status !== row.status ||
    record.typeId !== row.typeId
  )
    return true
  if (!flow) return false
  return nodeChoices(row.nodeTargets ?? []).some(
    ({ node, attempt, revision }) => {
      const state = flow.nodes.find((one) => one.nodeId === node.id)
      return (
        state?.state !== 'active' ||
        state.attempt !== attempt ||
        state.submissionRevision !== revision
      )
    },
  )
}

function transitions(
  { row, record, current }: Pinned,
  type: RecordType,
  done: boolean,
) {
  const statuses = record
    ? statusesIn(record, type)
    : current
      ? current.statuses.map(({ id, name, category }) => ({
          id,
          label: name,
          done: category === 'done',
        }))
      : statusOptions(type)
  return statuses.flatMap(({ id: key, label, done: finished }): Step[] => {
    const target = allowedStep(row, key, true)
    if (!target || (done && !finished)) return []
    const step: Step = {
      kind: 'status',
      key,
      label,
      row,
      archive: target.willArchive === true,
    }
    if (target.hasForm !== true && target.requiresForm !== true) return [step]
    if (!record) return []
    const form = record.flowTransitions?.find(
      ({ from, to }) => from === row.status && to === key,
    )?.form
    if (!form) return []
    const described = stepForm(key, record, type)
    const fields = described?.fields ?? []
    const lacking = form.fields.filter(
      ({ id, required }) =>
        required === true &&
        !Object.hasOwn(record.values, id) &&
        !fields.some((field) => field.id === fieldPrefix + id),
    )
    return [
      {
        ...step,
        form: {
          name: form.name,
          raw: form.fields,
          fields,
          before: described?.values ?? new Map(),
          lacking: lacking.map((field) => field.name),
        },
      },
    ]
  })
}

function intersect(group: Group, row: RecordRow, steps: readonly Step[]) {
  const byKey = new Map(steps.map((step) => [step.key, step]))
  if (!group.rows.length) {
    for (const step of steps) group.actions.set(step.key, [step])
  } else {
    for (const [key, items] of group.actions) {
      const step = byKey.get(key)
      if (step) items.push(step)
      else group.actions.delete(key)
    }
  }
  group.rows.push(row)
}

export function groupsOf(
  mode: Mode,
  items: readonly Pinned[],
  type: RecordType,
  me: string,
  directory: Directory,
) {
  const groups = new Map<string, Group>()
  for (const item of items) {
    const { row, record } = item
    const workflowId = record ? record.workflowId : item.current?.id
    const stays = unchanged(row, mode)
    // A retired definition can have the same ID as the new one.
    const version =
      row.hasNewWorkflowVersion === true ? record?.workflow : undefined
    const key = JSON.stringify([row.typeId, workflowId, version, stays])
    const known = directory.find((one) => one.id === row.typeId)
    const group: Group = groups.get(key) ?? {
      key,
      typeName: known?.name ?? type.name,
      workflow: known?.workflows.find((one) => one.id === workflowId)?.name,
      actions: new Map(),
      rows: [],
      stays,
      conclusion: false,
    }
    const steps =
      stays !== undefined
        ? []
        : mode === 'node'
          ? nodeSteps(item, type, me)
          : transitions(item, type, mode === 'done')
    intersect(group, row, steps)
    const conclusion =
      group.conclusion ||
      (mode === 'node' &&
        row.nodeTargets?.some(
          (target) => target.requiresConclusion === true,
        ) === true)
    groups.set(key, { ...group, conclusion })
  }
  return [...groups.values()]
}
