import { Tooltip } from '@base-ui/react/tooltip'
import { createContext, useContext } from 'react'

export function createHints() {
  return {
    titles: Tooltip.createHandle<string>(),
    values: Tooltip.createHandle<string>(),
  }
}

export const hints = createContext<ReturnType<typeof createHints> | null>(null)

export function useHints() {
  const handles = useContext(hints)
  if (!handles) throw Error('BOARD_FRAME_REQUIRED')
  return handles
}
