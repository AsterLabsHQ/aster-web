import { createContext, type MouseEvent } from 'react'

export type NavTarget = {
  readonly href: string
  readonly onFollow: () => void
  readonly current?: boolean | 'ancestor'
}

export const FollowContext = createContext<(() => void) | null>(null)

export function currentPage(current: NavTarget['current']) {
  if (current === 'ancestor') return true
  return current === true ? 'page' : undefined
}

export function followLink(
  target: NavTarget,
  afterFollow: (() => void) | null,
) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return
    event.preventDefault()
    target.onFollow()
    afterFollow?.()
  }
}
