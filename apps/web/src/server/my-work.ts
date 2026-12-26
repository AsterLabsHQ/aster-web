import { connectMyWork } from '@aster/transport/my-work'
import type { MyWorkApi } from '@aster/work-items/mine'
import type { Server } from './guard'

export function openMyWork({ token, guard }: Server): MyWorkApi {
  const api = connectMyWork(token)
  return {
    list: ({ handlingStates, ...question }, signal) =>
      guard(
        api.listMyWork(
          { ...question, handlingStates: [...handlingStates] },
          signal,
        ),
      ),
  }
}
