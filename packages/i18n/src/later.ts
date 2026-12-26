import { use, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { LaterContext, speak } from './catalog'
import type { Texts } from './index'

// A part waits for its group like it does for its code.
export function createLaterMessages<Message extends string, Variables>(
  group: Parameters<NonNullable<Texts['later']>['get']>[0],
) {
  function useMessages() {
    const { t } = useTranslation()
    const arrival = useContext(LaterContext)?.get(group)?.()
    if (arrival) {
      arrival.wait()
      use(arrival.arriving)
    }
    return speak<Message, Variables>(t)
  }
  return useMessages
}
