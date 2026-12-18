import type { Density, Theme } from '@aster/tokens'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import {
  createContext,
  useContext,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'

type ScopeContextValue = {
  host: RefObject<HTMLDivElement | null>
  theme: Theme
}

const PortalHost = createContext<RefObject<HTMLDivElement | null> | null>(null)
const ScopeTheme = createContext<Theme | null>(null)
const ScopeDensity = createContext<Density | null>(null)

export function useDensity(): Density {
  const density = useContext(ScopeDensity)
  if (density === null) throw new Error('UI_SCOPE_REQUIRED')
  return density
}

export function useScope(): ScopeContextValue {
  const host = useContext(PortalHost)
  const theme = useContext(ScopeTheme)
  if (host === null || theme === null) throw new Error('UI_SCOPE_REQUIRED')
  return { host, theme }
}

export function Scope({
  density,
  theme,
  children,
}: {
  density: Density
  theme: Theme
  children: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
  return (
    <div data-density={density} data-theme={theme}>
      <div ref={host} data-overlay-host="" />
      <PortalHost.Provider value={host}>
        <ScopeTheme.Provider value={theme}>
          <ScopeDensity.Provider value={density}>
            <BaseTooltip.Provider delay={400} closeDelay={0}>
              {children}
            </BaseTooltip.Provider>
          </ScopeDensity.Provider>
        </ScopeTheme.Provider>
      </PortalHost.Provider>
    </div>
  )
}
