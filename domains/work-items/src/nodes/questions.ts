import type { RecordDetail, RecordType } from '../record/api'
import { describeField } from '../record/definition'
import type { FieldValues } from '../values'
import type { Flow, NodeAnswer } from './api'
import { endsWithNext, needsAll, type FlowStep } from './graph'

export type NodeActionKind = NodeAnswer['action']
type QuestionId = 'target' | 'conclusion' | 'overall' | 'comment' | 'reason'
export type Question = {
  readonly id: QuestionId
  readonly required: boolean
  // Without it the answer is a text.
  readonly options?: readonly { readonly id: string; readonly name: string }[]
}

// The fields of the form that this person can fill in, with what the item has.
export function describeForm(
  { forms }: Flow,
  { definition, state: { submitFieldIds = [] } }: FlowStep,
  detail: Pick<RecordDetail, 'record'>,
  type: RecordType,
) {
  const raw = (forms.get(definition.formId ?? '')?.fields ?? []).filter(
    ({ id, kind }) => submitFieldIds.includes(id) && kind !== 'formula',
  )
  const described = raw.flatMap(
    (field) => describeField(field, type, detail.record) ?? [],
  )
  const before: FieldValues = new Map(
    described.flatMap(({ shown, value }) =>
      value ? [[shown.id, value] as const] : [],
    ),
  )
  return {
    raw,
    before,
    fields: described.map(({ shown }) => shown),
    // What the node needs and nobody can enter here yet.
    lacking: raw
      .filter(
        (field) =>
          field.required === true &&
          !Object.keys(detail.record.values).includes(field.id) &&
          !describeField(field, type, detail.record),
      )
      .map(({ name }) => name),
  }
}

function questionsOf(
  kind: NodeActionKind,
  flow: Flow,
  step: FlowStep,
  ends: boolean,
): readonly Question[] {
  const { definition, state } = step
  const { conclusion } = definition
  const options = conclusion?.options ?? []
  const reason = { id: 'reason', required: true } as const
  const overall = { id: 'overall', required: true, options } as const
  switch (kind) {
    case 'return':
      return [
        {
          id: 'target',
          required: true,
          options: flow.definitions.filter(({ id }) =>
            (state.returnTargetNodeIds ?? []).includes(id),
          ),
        },
        reason,
      ]
    case 'override_confirm':
      return conclusion ? [overall, reason] : [reason]
    case 'confirm':
      if (!conclusion) return []
      return [
        { id: 'conclusion', required: true, options },
        // The conclusion of a single owner is the one of the node.
        ...(ends &&
        needsAll(definition) &&
        conclusion.overall === 'independent' &&
        (state.assigneeIds ?? []).length > 1
          ? [overall]
          : []),
        ...(conclusion.comment === 'none'
          ? []
          : [
              {
                id: 'comment',
                required: conclusion.comment === 'required',
              } as const,
            ]),
      ]
  }
}

// What an action asks for.
// What the project asks people to read before they end the node.
export function tipOf({ definition }: FlowStep) {
  const { completion, completionTips } = definition
  return completion !== 'automatic' && (completionTips?.trim() ?? '') !== ''
    ? completionTips
    : undefined
}

export function needsOf(
  kind: NodeActionKind,
  flow: Flow,
  step: FlowStep,
  me: string,
  detail: RecordDetail,
  type: RecordType,
) {
  const ends =
    kind === 'override_confirm' ||
    (kind === 'confirm' && endsWithNext(step, me))
  const form = ends
    ? describeForm(flow, step, detail, type)
    : { raw: [], before: new Map(), fields: [], lacking: [] }
  const questions = questionsOf(kind, flow, step, ends)
  const tip = ends ? tipOf(step) : undefined
  const dialog =
    questions.length > 0 || form.fields.length > 0 || form.lacking.length > 0
      ? ({ kind: 'form', tip } as const)
      : tip === undefined
        ? undefined
        : ({ kind: 'confirm', tip } as const)
  return { form, questions, ends, dialog }
}
export type NodeNeeds = ReturnType<typeof needsOf>

// A conclusion that keeps the node open. The form waits until the node ends.
export function staysOpen(
  { definition }: FlowStep,
  kind: NodeActionKind,
  questions: readonly Question[],
  answers: ReadonlyMap<string, string>,
) {
  const { conclusion } = definition
  if (kind !== 'confirm' || conclusion?.requirePass !== true) return false
  const overall = questions.some(({ id }) => id === 'overall')
  // The server weighs the conclusions of several owners, so nobody knows it here.
  if (needsAll(definition) && conclusion.overall !== 'independent') return false
  const decisive = answers.get(overall ? 'overall' : 'conclusion')
  return conclusion.options.some(
    ({ id, outcome }) => id === decisive && outcome === 'failed',
  )
}
