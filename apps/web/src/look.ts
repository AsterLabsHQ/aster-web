import type { Scope } from '@aster/ui'
import { createContext, type ComponentProps } from 'react'

export type Look = Pick<ComponentProps<typeof Scope>, 'theme' | 'density'>

// The theme and the density of the whole app, for the menu that changes them.
export const LookContext = createContext<{
  readonly look: Look
  readonly onLookChange: (look: Look) => void
} | null>(null)
