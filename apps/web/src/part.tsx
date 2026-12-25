import {
  Suspense,
  lazy,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { AssetLoadFailure } from './policy'

// Something that loads when somebody goes there. When it does not load, the page fails.
// React keeps a failed import for ever, so the next visit gets a new one.
export function part<Props>(bring: () => Promise<ComponentType<Props>>) {
  const load = () =>
    lazy(async () => {
      try {
        return { default: await bring() }
      } catch {
        next = load()
        throw new AssetLoadFailure()
      }
    })
  let next = load()
  return function Part({
    waiting,
    children,
  }: {
    waiting: ReactNode
    children: (loaded: ReturnType<typeof load>) => ReactNode
  }) {
    const [loaded] = useState(() => next)
    return <Suspense fallback={waiting}>{children(loaded)}</Suspense>
  }
}
