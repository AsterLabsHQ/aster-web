import type {
  RecordRow,
  RecordType,
} from '../../domains/work-items/src/record/api'
import type { Flow } from '../../domains/work-items/src/nodes/api'
import {
  type planOf,
  workflowInput,
} from '../../domains/work-items/src/bulk/workflow/input'
import type { NodeTarget } from '../../domains/work-items/src/bulk/workflow/nodes'
import type { FieldValues } from '../../domains/work-items/src/values'

export const workflow = {
  statuses: [
    { id: 'open', name: 'Open', category: 'todo' },
    { id: 'review', name: 'Review', category: 'in_progress' },
    { id: 'closed', name: 'Closed', category: 'done' },
  ],
  transitions: [
    { from: 'open', to: 'review' },
    { from: 'open', to: 'closed' },
  ],
} as const
export const story: RecordType = {
  id: 'story',
  name: 'Story',
  isTask: false,
  fields: [],
  workflow,
}
export const close = { status: 'closed', allowed: true }
export const review = { status: 'review', allowed: true }
export function row(id: string, changes: Partial<RecordRow> = {}): RecordRow {
  return {
    id,
    revision: 'revision-' + id,
    title: 'Item ' + id,
    typeId: story.id,
    values: {},
    status: 'open',
    statusName: 'Open',
    statusCategory: 'todo',
    actions: { update: false, batchUpdate: true, transition: true },
    createdAt: '2026-06-01T00:00:00Z',
    canEdit: false,
    writableFieldIds: [],
    batchAllowed: true,
    assigneeIds: [],
    targets: [review, close],
    ...changes,
  }
}
export function request(
  plan: ReturnType<typeof planOf>,
  values: FieldValues = new Map(),
  reasons: ReadonlyMap<string, string> = new Map(),
): ReturnType<typeof workflowInput> {
  return workflowInput(plan, reasons, values, story, 17)
}

export const confirm: NodeTarget = {
  node: { id: 'review', name: 'Review' },
  attempt: 3,
  revision: 'submission',
  action: 'confirm',
  allowed: true,
}
export const back: NodeTarget = {
  ...confirm,
  action: 'return',
  returnTo: { id: 'design', name: 'Design' },
}
export function nodeRow(id: string, nodeTargets: readonly NodeTarget[]) {
  return row(id, {
    targets: [],
    nodeTargets,
    hasNodeFlow: true,
    actions: { update: true, batchUpdate: true, transition: false },
  })
}

export function approval(id: string, waits: boolean) {
  const one = nodeRow(id, [{ ...confirm, hasForm: true, waits }])
  const flow: Flow = {
    definitions: [{ ...confirm.node, completion: 'all', formId: 'approval' }],
    edges: [],
    attempts: [],
    nodes: [
      {
        nodeId: 'review',
        state: 'active',
        attempt: 3,
        submissionRevision: 'submission',
        assigneeIds: ['me', 'other'],
        confirmedMemberIds: waits ? [] : ['other'],
        submitFieldIds: ['note'],
      },
    ],
    forms: new Map([
      [
        'approval',
        {
          fields: [
            { id: 'note', name: 'Note', kind: 'text' as const },
            { id: 'secret', name: 'Private', kind: 'text' as const },
          ],
        },
      ],
    ]),
  }
  return { row: one, record: one, flow }
}
