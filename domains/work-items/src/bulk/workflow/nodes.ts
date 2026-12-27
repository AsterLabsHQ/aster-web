type NodeName = { readonly id: string; readonly name: string }

// The server checks each action separately, even on the same node.
export type NodeTarget = {
  readonly node: NodeName
  readonly attempt: number
  readonly revision?: string
  readonly action: 'confirm' | 'return'
  readonly returnTo?: NodeName
  readonly allowed: boolean
  readonly waits?: boolean
  readonly hasForm?: boolean
  readonly requiresForm?: boolean
  readonly requiresConclusion?: boolean
}

export type NodeChoice = {
  readonly key: string
  readonly node: NodeName
  readonly revision: string
  readonly attempt: number
  readonly waits: boolean
} & (
  | { readonly kind: 'confirm'; readonly hasForm: boolean }
  | { readonly kind: 'return'; readonly target: NodeName }
)

export function nodeChoices(targets: readonly NodeTarget[]) {
  return targets.flatMap((target): NodeChoice[] => {
    const { action, node, returnTo, allowed, revision, attempt } = target
    if (!allowed || revision === undefined) return []
    const shared = {
      key: JSON.stringify([node.id, action, returnTo?.id]),
      node,
      revision,
      attempt,
      waits: target.waits === true,
    }
    if (action === 'return')
      return returnTo ? [{ ...shared, kind: action, target: returnTo }] : []
    // A conclusion belongs to an individual confirmation.
    if (target.requiresConclusion === true) return []
    return [
      {
        ...shared,
        kind: action,
        hasForm: target.hasForm === true || target.requiresForm === true,
      },
    ]
  })
}
