import type { ComponentType } from 'react'

type View<Context> = ComponentType<{ readonly context: Context }>

// A part of a page that loads when it is shown.
export type Part<Context> = {
  // What was shown before is there at once.
  readonly loaded: () => View<Context> | undefined
  readonly load: () => Promise<View<Context>>
}

export function createPart<Context>(
  bring: () => Promise<{ default: View<Context> }>,
): Part<Context> {
  let shown: View<Context> | undefined
  return {
    loaded: () => shown,
    load: async () => {
      shown = (await bring()).default
      return shown
    },
  }
}
