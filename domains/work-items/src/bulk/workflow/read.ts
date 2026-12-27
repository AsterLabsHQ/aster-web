import { useAnswer, type CancellationSignal } from '@aster/platform'
import type { RecordRow } from '../../record/api'
import {
  groupsOf,
  outdated,
  unchanged,
  workflowFor,
  type Pinned,
} from './groups'
import { nodeChoices } from './nodes'
import type { WorkflowProps } from './props'

type Request = Pick<
  WorkflowProps,
  'api' | 'projectId' | 'configRevision' | 'mode' | 'rows' | 'schema' | 'type'
>

function hasForm({
  allowed,
  hasForm,
  requiresForm,
}: RecordRow['targets'][number]) {
  return allowed && (hasForm === true || requiresForm === true)
}

async function readPinned(source: Request, signal: CancellationSignal) {
  const { projectId, mode, api, rows, schema, type, configRevision } = source
  const statuses = new Set(schema.statuses.map((status) => status.id))
  const mixed = rows.some((row) => row.typeId !== type.id)
  // The list's default workflow alone cannot prove that an ID means done
  // in the workflow of the selected item.
  const projected =
    mode === 'done' || mixed || rows.length > 1
      ? await api.bulk.workflows(projectId, signal)
      : undefined
  const changed = { stale: [], groups: [], changed: true }
  if (projected && projected.configRevision !== configRevision) return changed
  const known = new Map(projected?.types.map((one) => [one.id, one]))
  if (mixed && rows.some((row) => !known.has(row.typeId)))
    throw new Error('WORKFLOW_TYPE')
  // Read the pinned definitions only for ambiguous choices, forms and nodes that
  // somebody confirms. The list already carries the authorized targets, including the node attempts.
  async function read(row: RecordRow): Promise<Pinned> {
    const current = workflowFor(row, known.get(row.typeId)?.workflows ?? [])
    if (unchanged(row, mode) !== undefined)
      return current ? { row, current } : { row }
    // The targets do not say that a node has a message for people to read first.
    const confirms = nodeChoices(row.nodeTargets ?? []).some(
      (choice) => choice.kind === 'confirm',
    )
    if (!confirms && !row.targets.some(hasForm)) {
      if (current) return { row, current }
      if (
        !projected &&
        row.hasNewWorkflowVersion !== true &&
        row.targets.every((target) => statuses.has(target.status))
      )
        return { row }
    }
    const place = { projectId, recordId: row.id }
    const record = await api.readStep(place, signal)
    if (!confirms || !record || record.revision !== row.revision)
      return { row, record }
    const flow = await api.nodes.read(place, signal)
    return { row, record, flow }
  }
  const items: Pinned[] = []
  for (let start = 0; start < rows.length; start += 4) {
    if (signal.aborted) throw new Error('WORKFLOW_CANCELED')
    items.push(...(await Promise.all(rows.slice(start, start + 4).map(read))))
  }
  const named = items.some((item) => item.record?.workflowId !== undefined)
  const directory =
    projected ??
    (named ? await api.bulk.workflows(projectId, signal) : undefined)
  if (directory && directory.configRevision !== configRevision) return changed
  const stale = items.filter(outdated)
  return {
    stale,
    changed: stale.length > 0,
    groups: stale.length
      ? []
      : groupsOf(mode, items, type, schema.people.me, directory?.types ?? []),
  }
}

export function useWorkflowGroups(source: Request) {
  const { rows, mode, projectId, configRevision } = source
  return useAnswer({
    kind: 'preview',
    name: [
      'bulk-workflows',
      projectId,
      mode,
      configRevision,
      rows.map(
        ({ id, revision, targets, nodeTargets, actions, batchAllowed }) => [
          id,
          revision,
          targets,
          nodeTargets,
          actions,
          batchAllowed,
        ],
      ),
    ],
    staleTime: Infinity,
    read: (signal) => readPinned(source, signal),
    select: (value) => value,
  })
}
