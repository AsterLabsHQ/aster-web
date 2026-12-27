import { HttpError } from '@aster/transport'
import { connectDevelopment } from '@aster/transport/development'
import type {
  DevelopmentApi,
  DevelopmentRefusal,
} from '@aster/work-items/development'
import { settle, type Server } from './guard'

function refusalOf(error: unknown): DevelopmentRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

export function openDevelopment({ token, guard }: Server): DevelopmentApi {
  const api = connectDevelopment(token)
  const settled = settle(guard, refusalOf)
  return {
    list: (place, signal) => guard(api.listDevelopmentLinks(place, signal)),
    add: async (place, link) => {
      const answer = await settled(
        api.addDevelopmentLink(place, link).then((code) => ({ code })),
      )
      if (typeof answer === 'string') return answer
      if (answer.code === undefined) return undefined
      return answer.code === 'development_link_limit' ? 'limit' : 'gone'
    },
    remove: (place, id) =>
      settled(api.removeDevelopmentLink(place, id).then(() => undefined)),
  }
}
