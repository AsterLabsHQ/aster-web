import { ChevronRight } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import { followLink, type NavTarget } from './nav-target'
import { Skeleton } from './skeleton'

export type PlaceListProps = {
  readonly label: string
  readonly children: ReactNode
}
export type PlaceProps = {
  // Without it, the row leads nowhere.
  readonly to?: NavTarget
  readonly mark: ReactNode
  readonly text: string
}

const frame =
  'overflow-hidden rounded-md border border-border bg-card text-card-foreground'

// Spaces or projects as links, one below the other.
export function PlaceList({ label, children }: PlaceListProps) {
  return (
    <div className="p-4">
      <ul aria-label={label} data-place-list="" className={frame}>
        {children}
      </ul>
    </div>
  )
}

// APG Link. A single destination can also stand on its own without a list.
export function PlaceLink({
  to,
  row = false,
  children,
}: {
  readonly to: NavTarget
  readonly row?: boolean
  readonly children: ReactNode
}) {
  return (
    <a
      href={to.href}
      onClick={followLink(to, null)}
      className={
        row
          ? 'flex min-h-control-xl items-center gap-3 px-4 py-2 hover:bg-accent focus-visible:-outline-offset-2 motion-safe:transition-colors motion-safe:duration-fast'
          : 'inline-flex min-h-6 min-w-6 items-center rounded-xs text-link underline underline-offset-2'
      }
    >
      {children}
    </a>
  )
}

export function Place({ to, mark, text }: PlaceProps) {
  const content = (
    <>
      <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
        {mark}
      </span>
      <span className="min-w-0 flex-1 text-body wrap-anywhere">{text}</span>
    </>
  )
  return (
    <li>
      {to ? (
        <PlaceLink to={to} row>
          {content}
          <span className="text-muted-foreground">
            <ChevronRight size="sm" />
          </span>
        </PlaceLink>
      ) : (
        <div className="flex min-h-control-xl items-center gap-3 px-4 py-2">
          {content}
        </div>
      )}
    </li>
  )
}

function SkeletonRow() {
  return (
    <div className="flex min-h-control-xl items-center gap-3 px-4 py-2">
      <Skeleton shape="circle" size="md" />
      <div className="w-40">
        <Skeleton shape="text" size="xs" />
      </div>
    </div>
  )
}

export function PlaceSkeleton({ label }: { label: string }) {
  return (
    <div className="p-4">
      <output className="sr-only">{label}</output>
      <div aria-hidden="true" data-place-list="" className={frame}>
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </div>
    </div>
  )
}
