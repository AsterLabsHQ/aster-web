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
const entry = {
  id,
  typeId: id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  icon: z.exactOptional(
    z.enum(['layers', 'list', 'board', 'box', 'bookmark', 'clipboard']),
  ),
  visibleGroupIds: z.exactOptional(z.array(id).check(z.maxLength(80))),
  defaultViewId: z.exactOptional(id),
}
// The server may leave out an empty list and the flag of a visible entry.
const module: z.ZodMiniType<Schemas['ProjectModule']> = z.looseObject({
  ...entry,
  hidden: z._default(z.boolean(), false),
})
const limit = z.maxLength(160)
const configuration = z.object({
  revision: positiveRevision,
  modules: z._default(z.array(module).check(limit), []),
})
// The server keeps the parts that are left out, such as the templates of tasks.
const content: z.ZodMiniType<
  Pick<Body<'publishProjectConfiguration'>, 'revision' | 'modules'>
> = z.strictObject({
  revision: positiveRevision,
  modules: z
    .array(z.looseObject({ ...entry, hidden: z.boolean() }))
    .check(limit),
})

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
