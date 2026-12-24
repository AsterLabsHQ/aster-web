import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { cva } from 'class-variance-authority'
import { createContext, useContext, type ReactNode } from 'react'
import { CountBadge, type CountBadgeProps } from './badge'

export type TabsVariant = 'view' | 'section' | 'segmented'

export type TabsProps = {
  value?: string | null | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string | null) => void) | undefined
  variant?: TabsVariant
  children: ReactNode
}

export type TabListProps = {
  label: string
  children: ReactNode
}

export type TabProps = {
  value: string
  disabled?: boolean
  children: ReactNode
} & (
  | { count?: never; countLabel?: never; formatCount?: never }
  | {
      count: number
      countLabel: string
      formatCount: CountBadgeProps['format']
    }
)

export type TabPanelProps = {
  value: string
  focusable?: boolean
  children: ReactNode
}

const TabsVariantContext = createContext<TabsVariant>('view')

const tabList = cva('', {
  variants: {
    variant: {
      view: 'flex gap-1',
      section:
        '-mb-px flex gap-6 overflow-x-auto overflow-y-hidden pb-px whitespace-nowrap',
      segmented: 'relative inline-flex items-center rounded-sm bg-muted p-0.5',
    },
  },
})

const tab = cva(
  'inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground data-active:font-medium data-active:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-60 motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      variant: {
        view: 'h-control-sm rounded-sm px-3 text-body hover:bg-accent data-active:bg-muted data-active:hover:bg-muted-hover',
        section:
          'relative h-control-lg min-w-6 shrink-0 justify-center text-body hover:text-foreground data-active:after:absolute data-active:after:inset-x-0 data-active:after:-bottom-px data-active:after:h-0.5 data-active:after:bg-selected-foreground',
        segmented:
          'relative h-6 min-w-6 justify-center rounded-xs px-2.5 text-caption hover:text-foreground',
      },
    },
  },
)

function wrapTabChange(onValueChange: TabsProps['onValueChange']) {
  if (onValueChange === undefined) return undefined
  return (next: unknown) => {
    if (next === null || typeof next === 'string') onValueChange(next)
  }
}

export function Tabs({
  value,
  defaultValue,
  onValueChange,
  variant = 'view',
  children,
}: TabsProps) {
  return (
    <TabsVariantContext.Provider value={variant}>
      <BaseTabs.Root
        value={value}
        defaultValue={defaultValue}
        onValueChange={wrapTabChange(onValueChange)}
      >
        {children}
      </BaseTabs.Root>
    </TabsVariantContext.Provider>
  )
}

export function TabList({ label, children }: TabListProps) {
  const variant = useContext(TabsVariantContext)
  const list = (
    <BaseTabs.List
      aria-label={label}
      className={tabList({ variant })}
      data-tab-strip={variant === 'section' ? '' : undefined}
    >
      {variant === 'segmented' && (
        <BaseTabs.Indicator
          data-testid="tabs-indicator"
          data-tabs-indicator=""
          className="pointer-events-none absolute top-0 left-0 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) translate-y-(--active-tab-top) rounded-xs bg-card shadow-raised motion-safe:transition-[translate,width] motion-safe:duration-base motion-safe:ease-enter"
        />
      )}
      {children}
    </BaseTabs.List>
  )
  // The mark of the selected tab lies on the line, which does not scroll.
  return variant === 'section' ? (
    <div className="border-b border-border">{list}</div>
  ) : (
    list
  )
}

export function Tab({
  value,
  count,
  countLabel,
  formatCount,
  disabled = false,
  children,
}: TabProps) {
  const variant = useContext(TabsVariantContext)
  return (
    <BaseTabs.Tab
      value={value}
      disabled={disabled}
      className={tab({ variant })}
    >
      {children}
      {count !== undefined && Number.isFinite(count) && count >= 1 && (
        <>
          <CountBadge count={count} format={formatCount} />
          <span className="sr-only">{countLabel}</span>
        </>
      )}
    </BaseTabs.Tab>
  )
}

export function TabPanel({ value, focusable = true, children }: TabPanelProps) {
  return (
    <BaseTabs.Panel
      value={value}
      tabIndex={focusable ? 0 : -1}
      className="min-w-0"
    >
      {children}
    </BaseTabs.Panel>
  )
}
