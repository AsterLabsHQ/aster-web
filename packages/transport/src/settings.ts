import * as z from 'zod/mini'
import { distinct } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  placeName,
  positiveRevision,
  read,
  send,
  spaceIconKey,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const spaceBaseTimeZone = z.string().check(z.minLength(1), z.maxLength(128))
const spaceSettings: z.ZodMiniType<Schemas['SpaceSettings']> = z.object({
  spaceId: id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  iconKey: spaceIconKey,
  baseTimeZone: spaceBaseTimeZone,
  showLateNodes: z.boolean(),
  revision: positiveRevision,
})
const spaceSettingsChange: z.ZodMiniType<Body<'updateSpaceSettings'>> =
  z.strictObject({
    name: placeName,
    iconKey: spaceIconKey,
    baseTimeZone: spaceBaseTimeZone,
    showLateNodes: z.boolean(),
    expectedRevision: positiveRevision,
  })
const spaceSettingsPath = '/open/v1/spaces/{spaceId}/settings'
const projectSettingsPath = '/open/v1/projects/{projectId}/settings'
const spacePolicyPath = '/open/v1/spaces/{spaceId}/access-policy'
const projectName = z.string().check(z.minLength(1), z.maxLength(120))
const projectSettings: z.ZodMiniType<Schemas['ProjectSettings']> = z.object({
  projectId: id,
  name: projectName,
  accessRequestsEnabled: z.boolean(),
})
const projectChange: z.ZodMiniType<Body<'updateProjectSettings'>> =
  z.strictObject({
    name: projectName,
    expectedName: projectName,
    accessRequestsEnabled: z.exactOptional(z.boolean()),
  })
const approverMemberIds = z.array(id).check(z.maxLength(50), z.refine(distinct))
const policyRevision = z.int().check(z.nonnegative())
const policy: z.ZodMiniType<Schemas['SpaceAccessPolicy']> = z.strictObject({
  revision: policyRevision,
  approverMemberIds,
})
const replacePolicy: z.ZodMiniType<Body<'replaceSpaceAccessPolicy'>> =
  z.strictObject({ expectedRevision: policyRevision, approverMemberIds })

const registry: Registry = [
  ['getProjectSettings', read(projectSettingsPath)],
  [
    'updateProjectSettings',
    {
      ...send('PUT', projectSettingsPath, projectChange),
      conflicts: { stale_project_settings: 'diff' },
    },
  ],
  ['getSpaceAccessPolicy', read(spacePolicyPath)],
  [
    'replaceSpaceAccessPolicy',
    {
      ...send('PUT', spacePolicyPath, replacePolicy),
      conflicts: { stale_space_access_policy_revision: 'diff' },
    },
  ],
  ['getSpaceSettings', read(spaceSettingsPath)],
  [
    'updateSpaceSettings',
    {
      ...send('PUT', spaceSettingsPath, spaceSettingsChange),
      conflicts: { stale_space_settings_revision: 'diff' },
    },
  ],
]

export function connectSettings(token: Token) {
  const request = createTransport(registry, token)
  return {
    readProjectSettings: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectSettings', {
        params: { projectId },
        signal,
      })
      return projectSettings.parse(value)
    },
    changeProjectSettings: async (
      projectId: string,
      body: Body<'updateProjectSettings'>,
    ) => {
      const { value } = await request('updateProjectSettings', {
        params: { projectId },
        body,
      })
      return projectSettings.parse(value)
    },
    readSpaceAccessPolicy: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('getSpaceAccessPolicy', {
        params: { spaceId },
        signal,
      })
      return policy.parse(value)
    },
    replaceSpaceAccessPolicy: async (
      spaceId: string,
      body: Body<'replaceSpaceAccessPolicy'>,
    ) => {
      const { value } = await request('replaceSpaceAccessPolicy', {
        params: { spaceId },
        body,
      })
      return policy.parse(value)
    },
    readSpaceSettings: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('getSpaceSettings', {
        params: { spaceId },
        signal,
      })
      return spaceSettings.parse(value)
    },
    changeSpaceSettings: async (
      spaceId: string,
      body: Body<'updateSpaceSettings'>,
    ) => {
      const { value } = await request('updateSpaceSettings', {
        params: { spaceId },
        body,
      })
      return spaceSettings.parse(value)
    },
  }
}
