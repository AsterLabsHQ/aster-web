import { kindOf } from '../../fields'
import type { RecordRow, RecordType } from '../../record/api'
import { toRecordChange } from '../../record/definition'
import type { WorkItemField, WorkItemValue } from '../../types'
import type { FieldValues } from '../../values'
import type { BatchInput, BatchNode, BatchTransition } from '../api'
import { reference } from '../model'
import type { Group, Step } from './groups'

type Answers = ReadonlyMap<string, string>
type Form = NonNullable<Step['form']>
type Section = {
  readonly id: string
  readonly form: Form
  readonly rows: RecordRow[]
  readonly required: Set<string>
  readonly recordId: string | undefined
}
type Chosen = {
  readonly group: Group
  readonly option: Step | undefined
  readonly reasonKey: string | undefined
}

function sectionFor(
  sections: Map<string, Section>,
  group: string,
  action: string,
  row: RecordRow,
  form: Form,
) {
  // Each staged file belongs to one item. Other identical forms can share an answer.
  const own = form.fields.some((field) => kindOf(field.type).place === 'files')
  const recordId = own ? row.id : undefined
  const id = JSON.stringify([
    group,
    action,
    form.name,
    form.raw.map((field) => [field.id, field.kind]),
    recordId,
  ])
  const section: Section = sections.get(id) ?? {
    id,
    form,
    rows: [],
    required: new Set(),
    recordId,
  }
  section.rows.push(row)
  for (const field of form.fields) {
    if (field.required === true && !form.before.has(field.id))
      section.required.add(field.id)
  }
  sections.set(id, section)
}

function fieldsIn(section: Section) {
  const { id, form, required } = section
  return form.fields.map((field): WorkItemField => ({
    ...field,
    id: JSON.stringify([id, field.id]),
    required: required.has(field.id),
  }))
}

export function planOf(groups: readonly Group[], choices: Answers) {
  const sections = new Map<string, Section>()
  const selected: Chosen[] = []
  const steps: Step[] = []
  const lacking = new Set<string>()
  for (const group of groups) {
    const chosen = choices.get(group.key)
    const moves =
      chosen === undefined
        ? group.actions.size === 1
          ? group.actions.values().next().value
          : undefined
        : group.actions.get(chosen)
    const option = moves?.[0]
    const reasonKey =
      option?.kind === 'return'
        ? JSON.stringify([group.key, option.key])
        : undefined
    selected.push({ group, option, reasonKey })
    for (const step of moves ?? []) {
      steps.push(step)
      const { form } = step
      if (!form) continue
      for (const name of form.lacking) lacking.add(name)
      if (form.fields.length)
        sectionFor(sections, group.key, step.key, step.row, form)
    }
  }
  return {
    selected,
    steps,
    lacking: [...lacking],
    forms: [...sections.values()].map((section) => ({
      ...section,
      fields: fieldsIn(section),
    })),
  }
}
type Plan = ReturnType<typeof planOf>

function answersFor(form: Plan['forms'][number], written: FieldValues) {
  const values = new Map<string, WorkItemValue>()
  form.fields.forEach((field, index) => {
    const current = form.form.fields.at(index)
    const value = written.get(field.id)
    if (current && value) values.set(current.id, value)
  })
  return values
}

export function validReason(value: string) {
  const length = Array.from(value.trim()).length
  return length > 0 && length <= 1000
}

// Return only the submitted parts of the form. Empty inputs leave each item's value alone.
export function workflowInput(
  plan: Plan,
  reasons: Answers,
  written: FieldValues,
  type: RecordType,
  expectedConfigRevision: number,
): BatchInput | undefined {
  if (
    plan.lacking.length ||
    plan.selected.some(({ option, group }) => !option && group.actions.size > 0)
  )
    return
  const forms = new Map<string, FieldValues>()
  for (const form of plan.forms) {
    const values = answersFor(form, written)
    for (const row of form.rows) forms.set(row.id, values)
  }
  const transitions: BatchTransition[] = []
  const nodes: BatchNode[] = []
  for (const { group, option, reasonKey } of plan.selected) {
    if (!option) continue
    const reason =
      reasonKey === undefined ? '' : (reasons.get(reasonKey) ?? '').trim()
    if (reasonKey !== undefined && !validReason(reason)) return
    for (const step of group.actions.get(option.key) ?? []) {
      const { row, form } = step
      const answers = forms.get(row.id)
      const change: ReturnType<typeof toRecordChange> =
        form && answers
          ? toRecordChange({ record: row, fields: form.raw }, type, {
              values: answers,
            })
          : {}
      if (change === undefined || change === 'moved') return
      const { values } = change
      if (step.kind === 'status') {
        transitions.push({
          ...reference(row),
          status: step.key,
          ...(values && { transitionValues: values }),
        })
      } else {
        const at = {
          id: row.id,
          nodeId: step.node.id,
          revision: step.revision,
          attempt: step.attempt,
        }
        nodes.push(
          step.kind === 'return'
            ? { ...at, action: step.kind, reason, targetNodeId: step.target.id }
            : { ...at, action: step.kind, ...(values && { values }) },
        )
      }
    }
  }
  if (nodes.length > 0 && !transitions.length)
    return { action: 'node', expectedConfigRevision, items: nodes }
  if (transitions.length > 0 && !nodes.length)
    return { action: 'status', expectedConfigRevision, items: transitions }
  return
}
