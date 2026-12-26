import type { ReactNode } from 'react'
import { SectionTitle } from './block'
import { Box } from './layout'
import { PaneScroll } from './pane-scroll'
import { Skeleton } from './skeleton'

export function DrawerFooterBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-5 py-3">
      {children}
    </div>
  )
}

export function ItemBody({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 px-5 py-2">{children}</div>
  )
}
// An item that has the whole page. It scrolls above its footer.
export function ItemPage({
  children,
  footer,
}: {
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-card">
      <PaneScroll>
        <div className="mx-auto w-full max-w-224 py-3">{children}</div>
      </PaneScroll>
      {footer != null && footer !== false && (
        <div className="shrink-0 border-t border-border">
          <div className="mx-auto w-full max-w-224">{footer}</div>
        </div>
      )}
    </div>
  )
}
export function ItemPanel({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 py-4 wrap-anywhere">{children}</div>
}
// Forms and switches in a wide page. A control stays near the text it belongs to.
export function FormColumn({ children }: { children: ReactNode }) {
  return (
    <div className="grid w-full max-w-180 gap-5 py-4 wrap-anywhere">
      {children}
    </div>
  )
}
export function ItemHeading({ children }: { children: string }) {
  return <h2 className="text-title-lg wrap-anywhere">{children}</h2>
}

function FieldSkeletons({ rows }: { rows: 1 | 3 }) {
  const fields = rows === 1 ? [1, 2] : [1, 2, 3, 4, 5, 6]
  return (
    <div data-field-list="">
      <div data-drawer-fields="" className="grid gap-2">
        {fields.map((field) => (
          <Box key={field} className="flex h-control-md items-center">
            <div className="w-field-label shrink-0">
              <div className="w-2/3">
                <Skeleton shape="text" size="xs" />
              </div>
            </div>
            <div className="grow px-3">
              <Skeleton shape="text" size="xs" />
            </div>
          </Box>
        ))}
      </div>
    </div>
  )
}

function ParagraphSkeleton({ short = false }: { short?: boolean }) {
  return (
    <div className="grid gap-2">
      <div className="w-24">
        <Skeleton shape="text" size="sm" />
      </div>
      <Skeleton shape="text" size="xs" />
      <div className={short ? 'w-2/3' : 'w-11/12'}>
        <Skeleton shape="text" size="xs" />
      </div>
    </div>
  )
}

function FlowShape() {
  return (
    <div aria-hidden="true" className="grid gap-3">
      <div className="grid grid-cols-5 gap-5 rounded-md border border-border-subtle bg-sunken p-3">
        {[1, 2, 3, 4, 5].map((node) => (
          <Skeleton key={node} shape="block" size="sm" />
        ))}
      </div>
      <div className="rounded-md border border-border bg-card px-3 pb-3">
        <div className="flex h-control-xl items-center justify-between">
          <div className="w-24">
            <Skeleton shape="text" size="sm" />
          </div>
          <div className="w-24">
            <Skeleton shape="block" size="sm" />
          </div>
        </div>
        <FieldSkeletons rows={1} />
      </div>
    </div>
  )
}

// Stands where the workflow of an item comes later.
export function FlowSkeleton({ label }: { label: string }) {
  return (
    <div>
      <output className="sr-only">{label}</output>
      <FlowShape />
    </div>
  )
}

// `workflow` is the part above the tabs, which not every item has.
export function ItemSkeleton({
  label,
  workflow = true,
}: {
  label: string
  workflow?: boolean
}) {
  return (
    <>
      <output className="sr-only">{label}</output>
      {workflow && <FlowShape />}
      <div aria-hidden="true">
        <div className="flex h-control-lg items-center gap-6 border-b border-border">
          {[1, 2, 3].map((tab) => (
            <Box key={tab} className="w-14">
              <Skeleton shape="text" size="xs" />
            </Box>
          ))}
        </div>
        <ItemPanel>
          <div className="grid gap-2">
            <div className="w-20">
              <Skeleton shape="text" size="sm" />
            </div>
            <FieldSkeletons rows={3} />
          </div>
          <ParagraphSkeleton short />
          <ParagraphSkeleton />
        </ItemPanel>
      </div>
    </>
  )
}
export function ItemSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="grid gap-2">
      <SectionTitle level={3}>{title}</SectionTitle>
      {children}
    </section>
  )
}

export function DateAnchor({
  attach,
  children,
}: {
  attach: (node: HTMLDivElement | null) => void
  children: ReactNode
}) {
  return (
    <div
      ref={attach}
      className="flex h-control-md items-center rounded-sm border border-input bg-card px-3"
    >
      {children}
    </div>
  )
}
