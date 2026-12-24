import * as z from 'zod/mini'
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

const registry: Registry = [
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
