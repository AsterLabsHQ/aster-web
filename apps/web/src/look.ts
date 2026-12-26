import type { Scope } from '@aster/ui'
import { createContext, useContext, type ComponentProps } from 'react'

export type Look = Pick<ComponentProps<typeof Scope>, 'theme' | 'density'>

// The menu and the settings page change the same scope.
export const LookContext = createContext<{
  readonly look: Look
  readonly onLookChange: (look: Look) => void
} | null>(null)

export function useLookChoices() {
  const settings = useContext(LookContext)
  if (!settings) throw new Error('LOOK_MISSING')
  const { look, onLookChange } = settings
  return [
    {
      name: 'dark',
      checked: look.theme === 'dark',
      change: (dark: boolean) => {
        onLookChange({ ...look, theme: dark ? 'dark' : 'light' })
      },
    },
    {
      name: 'compact',
      checked: look.density === 'compact',
      change: (compact: boolean) => {
        onLookChange({
          ...look,
          density: compact ? 'compact' : 'comfortable',
        })
      },
    },
  ] as const
}
