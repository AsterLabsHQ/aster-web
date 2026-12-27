import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import { watchMessages } from '../agent-log-size'

const TileObserver = createContext<ReturnType<typeof watchMessages> | null>(
  null,
)

export function MetricGrid({ children }: { children: ReactNode }) {
  const [watch] = useState(watchMessages)
  return (
    <TileObserver.Provider value={watch}>
      <div data-metric-grid="" className="min-w-0">
        <div className="grid min-w-0 gap-4">{children}</div>
      </div>
    </TileObserver.Provider>
  )
}

export function MetricTile({
  wide,
  children,
  placeholder,
}: {
  wide: boolean
  children: ReactNode
  placeholder?: ReactNode
}) {
  const watch = useContext(TileObserver)
  const [ready, setReady] = useState(false)
  // While content-visibility skips the tile, the browser defers its child's first layout.
  const observe = useCallback(
    (element: HTMLDivElement | null) => {
      if (element && watch)
        return watch(
          element,
          () => {
            setReady(true)
          },
          false,
        )
    },
    [watch],
  )
  if (!watch) throw Error('METRIC_GRID_REQUIRED')
  const pending = placeholder !== undefined && !ready
  return (
    <div
      data-metric-pending={pending || undefined}
      className={wide ? 'col-span-full min-w-0' : 'min-w-0'}
    >
      {pending ? (
        <div ref={observe} className="min-h-64">
          {placeholder}
        </div>
      ) : (
        children
      )}
    </div>
  )
}
