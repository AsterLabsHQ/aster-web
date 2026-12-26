import type { Sprint, SprintItem, SprintState } from './api'

const states: readonly SprintState[] = ['active', 'planned', 'completed']
export const sprintsByState = (sprints: readonly Sprint[]) =>
  states
    .map((state) => ({
      state,
      sprints: sprints.filter((sprint) => sprint.state === state),
    }))
    .filter((group) => group.sprints.length > 0)

export type ItemGroup = 'open' | 'done' | 'ended' | 'removed'
const groups: readonly ItemGroup[] = ['open', 'done', 'ended', 'removed']
function groupOf({ scope, completed, statusCategory }: SprintItem): ItemGroup {
  if (scope === 'removed') return 'removed'
  if (completed) return 'done'
  return statusCategory === 'terminated' ? 'ended' : 'open'
}
// `most`: how many rows the page has room for so far.
export function itemsByGroup(items: readonly SprintItem[], most: number) {
  let room = most
  return groups
    .map((group) => {
      const all = items.filter((item) => groupOf(item) === group)
      const shown = all.slice(0, room)
      room -= shown.length
      return { group, count: all.length, items: shown }
    })
    .filter(({ items: shown }) => shown.length > 0)
}
