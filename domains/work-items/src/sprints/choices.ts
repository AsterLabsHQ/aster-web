import type { CancellationSignal, Reading } from '@aster/platform'
import type { WorkItemStatus } from '../types'
import type { SprintState } from './api'

// In a query the sprint stands beside the fields of the type, whose names have a prefix.
export const sprintField = 'sprint'

// Whatever sprint is active when somebody looks, in the words of the server.
const activeSprints = 'active'

export type SprintChoice = {
  readonly id: string
  readonly title: string
  readonly state: SprintState
}

export type SprintChoicesApi = {
  // Active ones first, then planned ones, then those that are over.
  readonly sprints: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly SprintChoice[]>
}

function hueOf(state: SprintState): WorkItemStatus['hue'] {
  switch (state) {
    case 'active':
      return 'blue'
    case 'planned':
      return 'gray'
    case 'completed':
      return 'green'
  }
}

// What a person can choose in a filter. `current` is whatever runs at that time.
export function sprintOptions(
  sprints: readonly SprintChoice[],
  current: string,
) {
  return [
    { kind: 'option' as const, id: activeSprints, label: current },
    ...sprints.map(({ id, title, state }) => ({
      kind: 'option' as const,
      id,
      label: title,
      hue: hueOf(state),
    })),
  ]
}

// `null`: nobody plans the items of this type.
export function choicesReading(
  api: SprintChoicesApi,
  projectId: string,
  planned: boolean,
): Reading<readonly SprintChoice[] | null> {
  return {
    kind: 'metadata',
    name: ['sprint-choices', projectId, planned],
    staleTime: 60_000,
    read: (signal) =>
      planned ? api.sprints(projectId, signal) : Promise.resolve(null),
  }
}
