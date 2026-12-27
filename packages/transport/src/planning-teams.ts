import * as z from 'zod/mini'
import { distinct, uniqueIds } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  positiveRevision,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import { departmentId, groupName } from './project-groups'

const department = z.strictObject({
  id: departmentId,
  key: id,
  name: groupName,
  parentKey: z.exactOptional(z.union([id, z.literal('')])),
  active: z.boolean(),
  memberIds: z.array(id).check(z.maxLength(10000), z.refine(distinct)),
})
const directory: z.ZodMiniType<Schemas['OrganizationDirectory']> = z.object({
  revision: z.int().check(z.nonnegative()),
  departments: z.array(department).check(
    z.maxLength(1000),
    z.refine(uniqueIds),
    z.refine((rows) => distinct(rows.map((row) => row.key))),
    z.refine(
      (rows) =>
        rows.reduce((sum, row) => sum + row.memberIds.length, 0) <= 10000,
    ),
  ),
  reportingLines: z
    .array(z.strictObject({ memberId: id, managerId: id }))
    .check(
      z.maxLength(10000),
      z.refine((rows) => distinct(rows.map((row) => row.memberId))),
    ),
})

const planningId = departmentId.check(
  z.refine((value) => value !== '00000000-0000-0000-0000-000000000000'),
)
const settings = {
  name: groupName,
  visibility: z.enum(['spaces', 'members']),
}
const version = { revision: positiveRevision, active: z.boolean() }
const summary = z.strictObject({
  ...settings,
  ...version,
  id: planningId,
  createdAt: moment,
  updatedAt: moment,
}) satisfies z.ZodMiniType<Schemas['PlanningTeamSummary']>
const page = z.strictObject({
  items: z.array(summary).check(z.refine(uniqueIds)),
})
const ids = z.array(id).check(z.refine(distinct))
const departments = z.array(planningId).check(z.refine(distinct))
const team: z.ZodMiniType<Schemas['PlanningTeam']> = z.strictObject({
  ...summary.shape,
  memberIds: ids,
  departmentIds: departments,
  spaceIds: ids,
})

// The server clears omitted lists, so require each one even when empty.
type Create = Pick<Body<'createPlanningTeam'>, 'name' | 'visibility'> & {
  memberIds: readonly string[]
  departmentIds: readonly string[]
  spaceIds: readonly string[]
}
type Update = Create &
  Required<Pick<Body<'updatePlanningTeam'>, 'active' | 'revision'>>
const input = {
  ...settings,
  memberIds: ids.check(z.maxLength(1000)),
  departmentIds: departments.check(z.maxLength(1000)),
  spaceIds: ids.check(z.minLength(1), z.maxLength(1000)),
}
function hasRoster({ memberIds, departmentIds }: Create) {
  return memberIds.length > 0 || departmentIds.length > 0
}
const create: z.ZodMiniType<Create> = z
  .strictObject(input)
  .check(z.refine(hasRoster))
const replace: z.ZodMiniType<Update> = z
  .strictObject({ ...input, ...version })
  .check(z.refine(hasRoster))

const teams = '/open/v1/planning-teams'
const one = teams + '/{teamId}'
const registry: Registry = [
  ['getOrganizationDirectory', read('/open/v1/tenant/organization-directory')],
  ['listPlanningTeams', read(teams)],
  ['getPlanningTeam', read(one)],
  ['createPlanningTeam', { ...send('POST', teams, create), statuses: [201] }],
  [
    'updatePlanningTeam',
    {
      ...send('PUT', one, replace),
      preconditions: ['configurationRevision'],
      conflicts: { stale_planning_team_revision: 'diff' },
    },
  ],
]

function requestedTeam(teamId: string, value: unknown) {
  const result = team.parse(value)
  if (result.id !== teamId) throw new Error('PLANNING_TEAM')
  return result
}

export function connectPlanningTeams(token: Token) {
  const request = createTransport(registry, token)
  return {
    getOrganizationDirectory: async (signal: Cancellation) => {
      const { value } = await request('getOrganizationDirectory', { signal })
      return directory.parse(value)
    },
    listPlanningTeams: async (signal: Cancellation) => {
      const { value } = await request('listPlanningTeams', { signal })
      return page.parse(value).items
    },
    getPlanningTeam: async (teamId: string, signal: Cancellation) => {
      const { value } = await request('getPlanningTeam', {
        params: { teamId: planningId.parse(teamId) },
        signal,
      })
      return requestedTeam(teamId, value)
    },
    createPlanningTeam: async (body: Create) => {
      const { value } = await request('createPlanningTeam', { body })
      return team.parse(value)
    },
    updatePlanningTeam: async (teamId: string, body: Update) => {
      const { value } = await request('updatePlanningTeam', {
        params: { teamId: planningId.parse(teamId) },
        body,
      })
      return requestedTeam(teamId, value)
    },
  }
}
