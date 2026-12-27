import type {
  AccessPlace,
  AccessRequest,
  Decision,
  RequestedRole,
} from '../data/access'

const byPlace = {
  project: {
    kind: 'project',
    missing: 'projectGone',
    chooseRole: true,
    reason: 'accessReasonOptional',
    required: false,
  },
  space: {
    kind: 'space',
    missing: 'spaceGone',
    chooseRole: false,
    reason: 'accessReason',
    required: true,
  },
} as const

export function options(kind: AccessPlace['kind']) {
  return kind === 'project' ? byPlace.project : byPlace.space
}

export const roles: readonly RequestedRole[] = ['viewer', 'editor']

export function checkReason(kind: AccessPlace['kind'], text: string) {
  const reason = text.trim()
  if (options(kind).required && reason === '') return 'required'
  if (Array.from(reason).length > 500) return 'long'
  if (reason.includes(String.fromCharCode(0))) return 'invalid'
  return undefined
}

// A manager can correct an approval by changing or removing the new membership.
export function confirmDecision(managed: boolean, choice: Decision) {
  return choice.decision === 'reject' || !managed
}

export function afterDetail(
  rows: readonly AccessRequest[],
  request: AccessRequest,
) {
  return rows.flatMap((row) => {
    if (row.id !== request.id) return [row]
    return request.status === 'pending' ? [request] : []
  })
}
