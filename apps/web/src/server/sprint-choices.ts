import { connectSprints } from '@aster/transport/sprints'
import type { SprintChoicesApi } from '@aster/work-items'
import type { Server } from './guard'

type Choice = Awaited<ReturnType<SprintChoicesApi['sprints']>>[number]

// The latest ones are enough for a filter. Nobody looks for the sprint of three years ago
// in a list of names.
const mostPages = 4

export function openSprintChoices({ token, guard }: Server): SprintChoicesApi {
  const api = connectSprints(token)
  return {
    sprints: async (projectId, signal) => {
      const found: Choice[] = []
      let cursor: string | undefined
      for (let page = 0; page < mostPages; page++) {
        const { items, nextCursor } = await guard(
          api.listSprints(
            projectId,
            { ...(cursor !== undefined && { cursor }) },
            signal,
          ),
        )
        found.push(
          ...items.map(({ id, title, state }) => ({ id, title, state })),
        )
        cursor = nextCursor
        if (cursor === undefined) break
      }
      return found
    },
  }
}
