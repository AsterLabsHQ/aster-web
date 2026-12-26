import { connectMyTime } from '@aster/transport/my-time'
import type { MyTimeApi } from '@aster/work-items/my-time'
import type { Server } from './guard'

export function openMyTime({ token, guard }: Server): MyTimeApi {
  const api = connectMyTime(token)
  return {
    list: (question, signal) => guard(api.listMyWorkTime(question, signal)),
  }
}
