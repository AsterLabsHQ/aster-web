import type { Density, Theme } from '@aster/tokens'
import { CSPProvider } from '@base-ui/react/csp-provider'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import {
  createContext,
  useContext,
  useRef,
  useState,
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

// What opens inside an overlay belongs to it, and stands above it.
export function OverlayHost({
  host,
  children,
}: {
  host: RefObject<HTMLDivElement | null>
  children: ReactNode
}) {
  return <PortalHost.Provider value={host}>{children}</PortalHost.Provider>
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
  // A list can keep keyboard focus during a pointer press that opens an overlay.
  const [pointer, setPointer] = useState(false)
  function pointerDown() {
    setPointer(true)
  }
  function keyDown() {
    setPointer(false)
  }
  return (
    <div
      data-density={density}
      data-theme={theme}
      onPointerDownCapture={pointerDown}
      onKeyDownCapture={keyDown}
    >
      <div
        ref={host}
        data-overlay-host=""
        data-pointer={pointer ? '' : undefined}
      />
      <PortalHost.Provider value={host}>
        <ScopeTheme.Provider value={theme}>
          <ScopeDensity.Provider value={density}>
            {/* The browser refuses inline styles. `styles.css` holds the rule instead. */}
            <CSPProvider disableStyleElements>
              <BaseTooltip.Provider delay={400} closeDelay={0}>
                {children}
              </BaseTooltip.Provider>
            </CSPProvider>
          </ScopeDensity.Provider>
        </ScopeTheme.Provider>
      </PortalHost.Provider>
    </div>
  )
}
