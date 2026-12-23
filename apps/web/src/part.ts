import { lazy, type ComponentType } from 'react'
import { AssetLoadFailure } from './policy'

// A page that loads when somebody goes there. React keeps a failed import for ever,
// so `renew` puts a new part in its place for the next visit.
export function part<Props>(
  bring: () => Promise<ComponentType<Props>>,
  renew: () => void,
) {
  return lazy(async () => {
    try {
      return { default: await bring() }
    } catch {
      renew()
      throw new AssetLoadFailure()
    }
  })
}
