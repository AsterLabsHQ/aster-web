import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { cva } from 'class-variance-authority'
import { createContext, useContext, type ReactNode } from 'react'
import { CountBadge, type CountBadgeProps } from './badge'

export type TabsVariant = 'view' | 'section'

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
  children: ReactNode
}

const TabsVariantContext = createContext<TabsVariant>('view')

const tabList = cva('flex', {
  variants: {
    variant: {
      view: 'gap-1',
      section: 'gap-6 border-b border-border',
    },
  },
})

const tab = cva(
  'inline-flex cursor-pointer items-center gap-1.5 text-body text-muted-foreground transition-colors duration-fast data-active:font-medium data-active:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-60',
  {
    variants: {
      variant: {
        view: 'h-control-sm rounded-sm px-3 hover:bg-accent data-active:bg-muted data-active:hover:bg-muted-hover',
        section:
          'relative h-control-lg min-w-6 justify-center hover:text-foreground data-active:after:absolute data-active:after:inset-x-0 data-active:after:-bottom-px data-active:after:h-0.5 data-active:after:bg-selected-foreground',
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
  return (
    <BaseTabs.List aria-label={label} className={tabList({ variant })}>
      {children}
    </BaseTabs.List>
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

export function TabPanel({ value, children }: TabPanelProps) {
  return <BaseTabs.Panel value={value}>{children}</BaseTabs.Panel>
}
