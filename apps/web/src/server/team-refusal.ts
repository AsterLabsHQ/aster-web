import type { TeamRefusal } from '@aster/organization/teams'

export function teamRefusal(status: number, code: string): TeamRefusal {
  if (status === 403) return 'forbidden'
  if (status === 404 && code === 'planning_team_not_found') return 'gone'
  if (status === 409 && code === 'stale_planning_team_revision') return 'stale'
  if (status === 400) {
    switch (code) {
      case 'invalid_planning_team_members':
        return 'members'
      case 'invalid_planning_team_departments':
        return 'departments'
      case 'invalid_planning_team_spaces':
        return 'spaces'
      default:
        return 'invalid'
    }
  }
  return 'failed'
}
