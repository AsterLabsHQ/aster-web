import { useLayoutEffect } from 'react'
import { useMessages, type Message } from '@aster/i18n/web'
import { setTitle } from '@aster/platform/browser'

export function usePageTitle(message: Message) {
  const t = useMessages()
  const title = t(message)
  useLayoutEffect(() => {
    setTitle(title)
  }, [title])
  return title
}
