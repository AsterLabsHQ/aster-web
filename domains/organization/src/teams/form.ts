import type { Team, TeamSummary } from './api'

export type TeamDraft = Omit<Team, 'id' | 'revision'>

export function teamDraft(team?: Team): TeamDraft {
  return {
    name: team?.name ?? '',
    visibility: team?.visibility ?? 'members',
    active: team?.active ?? true,
    memberIds: team?.memberIds ?? [],
    departmentIds: team?.departmentIds ?? [],
    spaceIds: team?.spaceIds ?? [],
  }
}

export function teamRequest(draft: TeamDraft, source?: Team) {
  // The server replaces all three lists, even an origin that the person did not edit.
  const body = {
    name: draft.name.trim(),
    visibility: draft.visibility,
    memberIds: [...draft.memberIds],
    departmentIds: [...draft.departmentIds],
    spaceIds: [...draft.spaceIds],
  }
  return source
    ? {
        kind: 'update' as const,
        id: source.id,
        body: { ...body, active: draft.active, revision: source.revision },
      }
    : { kind: 'create' as const, body }
}

export function teamProblem(draft: TeamDraft) {
  const name = draft.name.trim()
  if (!name) return 'required'
  if (Array.from(name).length > 120) return 'name'
  if (!draft.memberIds.length && !draft.departmentIds.length) return 'roster'
  if (draft.memberIds.length > 1000) return 'members'
  if (draft.departmentIds.length > 1000) return 'departments'
  if (!draft.spaceIds.length || draft.spaceIds.length > 1000) return 'spaces'
  return undefined
}

// Apply only additions and removals that were made in this dialog.
function revisedIds(
  before: readonly string[],
  chosen: readonly string[],
  latest: readonly string[],
) {
  const original = new Set(before)
  const local = new Set(chosen)
  const result = new Set(latest)
  for (const id of original) if (!local.has(id)) result.delete(id)
  for (const id of local) if (!original.has(id)) result.add(id)
  return [...result]
}

export function reviewTeam(
  before: Team,
  draft: TeamDraft,
  latest: Team,
): TeamDraft {
  return {
    name: draft.name === before.name ? latest.name : draft.name,
    visibility:
      draft.visibility === before.visibility
        ? latest.visibility
        : draft.visibility,
    active: draft.active === before.active ? latest.active : draft.active,
    memberIds: revisedIds(before.memberIds, draft.memberIds, latest.memberIds),
    departmentIds: revisedIds(
      before.departmentIds,
      draft.departmentIds,
      latest.departmentIds,
    ),
    spaceIds: revisedIds(before.spaceIds, draft.spaceIds, latest.spaceIds),
  }
}

export function orderedTeams(teams: readonly TeamSummary[], locale: string) {
  const collator = new Intl.Collator(locale)
  return teams.toSorted((a, b) =>
    a.active === b.active
      ? collator.compare(a.name, b.name)
      : a.active
        ? -1
        : 1,
  )
}
