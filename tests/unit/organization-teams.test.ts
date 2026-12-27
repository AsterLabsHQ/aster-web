import { expect, it } from 'vitest'
import { teamRefusal } from '../../apps/web/src/server/team-refusal'
import type { Team } from '../../domains/organization/src/teams/api'
import { teamChoices } from '../../domains/organization/src/teams/choices'
import {
  orderedTeams,
  reviewTeam,
  teamDraft,
  teamProblem,
  teamRequest,
} from '../../domains/organization/src/teams/form'

const team: Team = {
  id: 'design',
  name: 'Design',
  revision: 8,
  visibility: 'spaces',
  active: true,
  memberIds: ['alice', 'bill'],
  departmentIds: ['studio', 'research'],
  spaceIds: ['product', 'engineering'],
}

it('creates an active, members-only team without an active flag or revision', () => {
  const draft = {
    ...teamDraft(),
    name: '  Studio  ',
    departmentIds: ['studio'],
    spaceIds: ['product'],
  }
  expect(teamProblem(draft)).toBeUndefined()
  expect(teamRequest(draft)).toEqual({
    kind: 'create',
    body: {
      name: 'Studio',
      visibility: 'members',
      memberIds: [],
      departmentIds: ['studio'],
      spaceIds: ['product'],
    },
  })
})

it('treats a change to active as a full replacement at the original revision', () => {
  const draft = { ...teamDraft(team), active: false }
  const expected = {
    name: 'Design',
    active: false,
    visibility: 'spaces',
    revision: 8,
    memberIds: ['alice', 'bill'],
    departmentIds: ['studio', 'research'],
    spaceIds: ['product', 'engineering'],
  }
  expect(teamRequest(draft, team)).toEqual({
    kind: 'update',
    id: team.id,
    body: expected,
  })
  expect(teamRequest({ ...draft, departmentIds: [] }, team).body).toEqual({
    ...expected,
    departmentIds: [],
  })
  expect(teamRequest({ ...draft, memberIds: [] }, team).body).toEqual({
    ...expected,
    memberIds: [],
  })
})

it('requires a roster origin and a space, checking the three limits separately', () => {
  const draft = { ...teamDraft(team), name: '  ' + '🌟'.repeat(120) + '  ' }
  expect(teamProblem(draft)).toBeUndefined()
  expect(teamProblem({ ...draft, name: '  ' })).toBe('required')
  expect(teamProblem({ ...draft, name: 'a' + draft.name })).toBe('name')
  expect(teamProblem({ ...draft, departmentIds: [], memberIds: [] })).toBe(
    'roster',
  )
  expect(teamProblem({ ...draft, spaceIds: [] })).toBe('spaces')
  const limit = Array.from({ length: 1000 }, (_, i) => String(i))
  expect(
    teamProblem({
      ...draft,
      departmentIds: limit,
      memberIds: limit,
      spaceIds: limit,
    }),
  ).toBeUndefined()
  const tooMany = [...limit, 'extra']
  expect(teamProblem({ ...draft, memberIds: tooMany })).toBe('members')
  expect(teamProblem({ ...draft, departmentIds: tooMany })).toBe('departments')
  expect(teamProblem({ ...draft, spaceIds: tooMany })).toBe('spaces')
})

it('replays explicit edits on a conflict and preserves concurrent changes for review', () => {
  const draft = {
    ...teamDraft(team),
    name: '  Art  ',
    memberIds: ['bill', 'cora'],
    departmentIds: ['research', 'marketing'],
    spaceIds: ['engineering', 'writing'],
  }
  const latest: Team = {
    ...team,
    revision: 11,
    name: 'New design',
    visibility: 'members',
    active: false,
    memberIds: ['alice', 'dan'],
    departmentIds: ['studio', 'research', 'support'],
    spaceIds: ['product', 'engineering', 'writing', 'sales'],
  }
  const reviewed = reviewTeam(team, draft, latest)
  expect(reviewed.name).toBe(draft.name)
  expect(teamRequest(reviewed, latest)).toEqual({
    kind: 'update',
    id: team.id,
    body: {
      name: 'Art',
      revision: 11,
      visibility: 'members',
      active: false,
      memberIds: ['dan', 'cora'],
      departmentIds: ['research', 'support', 'marketing'],
      spaceIds: ['engineering', 'writing', 'sales'],
    },
  })
  expect(teamRequest(draft, team).body).toMatchObject({
    memberIds: ['bill', 'cora'],
    spaceIds: ['engineering', 'writing'],
    revision: 8,
  })
  expect(reviewTeam(team, teamDraft(team), latest)).toEqual(teamDraft(latest))
})

it('keeps unavailable entries by name without offering them to a new team', () => {
  const choices = teamChoices(
    {
      members: [
        { id: 'old', name: 'Ada', kind: 'human', active: false },
        { id: 'bot', name: 'Planner', kind: 'agent', active: true },
      ],
      departments: [
        { id: 'd', name: 'Design', key: 'design', active: true },
        {
          id: 's',
          name: 'Studio',
          key: 'studio',
          parentKey: 'design',
          active: false,
        },
      ],
      spaces: [{ id: 'p', name: 'Product' }],
    },
    {
      inactive: (name) => name + ' (inactive)',
      within: (parent, name) => parent + ' / ' + name,
      missingMember: 'Unavailable member',
      missingDepartment: 'Unavailable department',
      missingSpace: 'Unavailable space',
    },
  )
  expect(choices.memberIds.choices([]).items).toEqual([
    { id: 'bot', label: 'Planner', kind: 'person', agent: true },
  ])
  expect(
    choices.departmentIds.choices([]).items.map((one) => one.label),
  ).toEqual(['Design'])
  expect(choices.memberIds.names(['old', 'missing'])).toEqual([
    'Ada (inactive)',
    'Unavailable member',
  ])
  expect(choices.departmentIds.names(['s'])).toEqual([
    'Design / Studio (inactive)',
  ])
  const { items, selected } = choices.spaceIds.choices(['private', 'p'])
  expect(selected.map((one) => one.label)).toEqual([
    'Unavailable space',
    'Product',
  ])
  expect(items.map((one) => one.id)).toEqual(['p', 'private'])
  expect(choices.spaceIds.choices(['p']).items.map((one) => one.id)).toEqual([
    'p',
  ])
})

it('sorts active teams first without changing the source', () => {
  const list = [
    { ...team, name: 'Alpha', active: false },
    team,
    { ...team, name: 'Beta' },
  ]
  expect(orderedTeams(list, 'en').map(({ name }) => name)).toEqual([
    'Beta',
    'Design',
    'Alpha',
  ])
  expect(list[0]?.name).toBe('Alpha')
})

it('offers conflict review only for the exact planning team revision refusal', () => {
  expect(teamRefusal(409, 'stale_planning_team_revision')).toBe('stale')
  expect(teamRefusal(409, 'stale_revision')).toBe('failed')
  expect(teamRefusal(400, 'stale_planning_team_revision')).toBe('invalid')
  expect(teamRefusal(400, 'invalid_planning_team')).toBe('invalid')
  expect(teamRefusal(400, 'invalid_planning_team_members')).toBe('members')
  expect(teamRefusal(400, 'invalid_planning_team_departments')).toBe(
    'departments',
  )
  expect(teamRefusal(400, 'invalid_planning_team_spaces')).toBe('spaces')
  expect(teamRefusal(404, 'planning_team_not_found')).toBe('gone')
  expect(teamRefusal(403, 'tenant_admin_required')).toBe('forbidden')
})
