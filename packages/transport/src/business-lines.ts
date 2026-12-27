import * as z from 'zod/mini'
import { createTransport, type Token, type Cancellation } from './index'
import { id, read, type Schemas } from './operations'

export const directoryRevision = z.int().check(z.nonnegative())

export const businessLine: z.ZodMiniType<Schemas['BusinessLine']> = z.object({
  id,
  name: z.string().check(z.minLength(1), z.maxLength(120)),
  parentId: z.exactOptional(id),
  routingKey: z.exactOptional(id),
  position: z.int().check(z.gte(0), z.lte(1_000_000)),
  active: z.boolean(),
  effectiveActive: z.boolean(),
})

// Children follow their parents, including retired lines.
function ordered(lines: readonly Schemas['BusinessLine'][]) {
  const known = new Set<string>()
  for (const line of lines) {
    if (
      known.has(line.id) ||
      (line.parentId !== undefined && !known.has(line.parentId))
    )
      return false
    known.add(line.id)
  }
  return true
}

const directory: z.ZodMiniType<Schemas['BusinessLineDirectory']> = z.object({
  revision: directoryRevision,
  items: z.array(businessLine).check(z.maxLength(2000), z.refine(ordered)),
})

export function businessLineReader(token: Token) {
  const request = createTransport(
    [
      [
        'getProjectBusinessLines',
        read('/open/v1/projects/{projectId}/business-lines'),
      ],
    ],
    token,
  )
  return async (projectId: string, signal: Cancellation) => {
    const { value } = await request('getProjectBusinessLines', {
      params: { projectId },
      signal,
    })
    return directory.parse(value)
  }
}
