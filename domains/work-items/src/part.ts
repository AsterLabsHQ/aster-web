import { defer, type Deferred } from '@aster/platform'
import type { ComponentType } from 'react'

// A part of a page that loads when it is shown.
export type Part<Context> = Deferred<
  ComponentType<{ readonly context: Context }>
>

export const createPart = <Context>(
  bring: () => Promise<{
    default: ComponentType<{ readonly context: Context }>
  }>,
): Part<Context> => defer(async () => (await bring()).default)
