import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  positiveRevision,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

// An entry goes back as it came. This schema names what the app reads or changes.
const module: z.ZodMiniType<
  Pick<Schemas['ProjectModule'], 'id' | 'typeId' | 'name' | 'hidden'> &
    Partial<Pick<Schemas['ProjectModule'], 'icon' | 'visibleGroupIds'>>
> = z.looseObject({
  id,
  typeId: id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  hidden: z.boolean(),
  icon: z.exactOptional(
    z.enum(['layers', 'list', 'board', 'box', 'bookmark', 'clipboard']),
  ),
  visibleGroupIds: z.exactOptional(z.array(id)),
})
const modules = z.array(module).check(z.maxLength(160))
const configuration = z.object({ revision: positiveRevision, modules })
// The server keeps the parts that are left out, such as the templates of tasks.
const content: z.ZodMiniType<
  Pick<Body<'publishProjectConfiguration'>, 'revision' | 'modules'>
> = z.strictObject({ revision: positiveRevision, modules })

const path = '/open/v1/projects/{projectId}/configuration'
const registry: Registry = [
  ['getProjectConfiguration', read(path)],
  [
    'publishProjectConfiguration',
    {
      ...send('PUT', path, content),
      preconditions: ['configurationRevision'],
      conflicts: { stale_config_revision: 'diff' },
    },
  ],
]

// The navigation of a project. It changes at once, without a draft.
export function connectConfiguration(token: Token) {
  const request = createTransport(registry, token)
  return {
    readModules: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectConfiguration', {
        params: { projectId },
        signal,
      })
      return configuration.parse(value)
    },
    saveModules: async (projectId: string, body: z.output<typeof content>) => {
      const { value } = await request('publishProjectConfiguration', {
        params: { projectId },
        body,
      })
      return configuration.parse(value)
    },
  }
}
