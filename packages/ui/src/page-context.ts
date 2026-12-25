import { createContext, type RefObject } from 'react'

// The page itself, for a focus whose place on it is gone.
export const PageContext = createContext<
  RefObject<HTMLElement | null> | undefined
>(undefined)
