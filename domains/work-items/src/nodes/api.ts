import type { CancellationSignal } from '@aster/platform'
import type { RecordChange, RecordField, RecordPlace } from '../record/api'

// How a node ends, as the project defines it.
export type NodeDefinition = {
  readonly id: string
  readonly name: string
  readonly milestone?: boolean
  // Without it, one owner is enough.
  readonly completion?: 'any' | 'all' | 'automatic'
  readonly completionTips?: string
  readonly formId?: string
  readonly conclusion?: {
    readonly options: readonly {
      readonly id: string
      readonly name: string
      readonly outcome: 'passed' | 'failed' | 'neutral'
    }[]
    // Without it, a comment is optional.
    readonly comment?: 'none' | 'optional' | 'required'
    // `independent`: the last owner chooses for all.
    readonly overall?: 'rule' | 'independent'
    // A conclusion that failed keeps the node open.
    readonly requirePass?: boolean
  }
}

// Where the item is, and what this person can do there.
export type NodeState = {
  readonly nodeId: string
  readonly attempt: number
  // `waiting`: its turn has come, and something else holds it.
  readonly state: 'inactive' | 'waiting' | 'active' | 'completed' | 'skipped'
  readonly confirmedMemberIds: readonly string[]
  readonly assigneeIds?: readonly string[]
  // An action names it. It changes with the node.
  readonly submissionRevision?: string
  readonly canSubmit?: boolean
  // In the name of the owners.
  readonly canSubmitOverride?: boolean
  readonly returnTargetNodeIds?: readonly string[]
  readonly submitFieldIds?: readonly string[]
  readonly finishedLate?: boolean
  // `blocked`: a review that failed keeps the node open.
  readonly conclusion?: {
    readonly optionId: string
    readonly blocked?: boolean
  }
}

type NodeAttempt = {
  readonly nodeId: string
  readonly attempt: number
  readonly votes: readonly {
    readonly memberId: string
    readonly confirmedAt: string
    readonly revokedAt?: string
  }[]
  readonly closedAt?: string
  // Somebody sent the item back from here.
  readonly returnReason?: string
  readonly returningMemberId?: string
  readonly returnTargetNodeId?: string
}

export type Flow = {
  readonly definitions: readonly NodeDefinition[]
  readonly edges: readonly { readonly from: string; readonly to: string }[]
  readonly forms: ReadonlyMap<
    string,
    { readonly fields: readonly Omit<RecordField, 'readOnly'>[] }
  >
  readonly nodes: readonly NodeState[]
  readonly attempts: readonly NodeAttempt[]
}

type Result = {
  values?: NonNullable<RecordChange['values']>
  comment?: string
  overallConclusionId?: string
}
type Coordinates = { readonly revision: string; readonly attempt: number }
export type NodeAnswer =
  | (Result & { readonly action: 'confirm'; conclusionId?: string })
  | (Result & { readonly action: 'override_confirm'; readonly reason: string })
  | {
      readonly action: 'return'
      readonly targetNodeId: string
      readonly reason: string
    }
type NodeAction = Coordinates & NodeAnswer

export type NodeRefusal =
  // The node is not where this person saw it.
  | 'stale'
  | 'forbidden'
  | 'gone'
  | 'invalid'
  | 'confirmed'
  | 'unchanged'
  | 'workTime'
  | 'owners'
  | 'failed'

export type NodesApi = {
  readonly read: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<Flow>
  readonly newKey: () => string
  // `undefined`: the server took it and works on it.
  readonly act: (
    place: RecordPlace & { readonly nodeId: string },
    key: string,
    action: NodeAction,
  ) => Promise<NodeRefusal | undefined>
}
