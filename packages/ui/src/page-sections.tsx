import { useState, type ReactNode } from 'react'
import { currentPage, followLink, type NavTarget } from './nav-target'

export type PageSection = {
  readonly id: string
  readonly text: string
  readonly to: NavTarget
}
export type PageSectionGroup = {
  readonly id: string
  readonly title: string
  readonly sections: readonly PageSection[]
}
export type PageSectionsProps = {
  readonly label: string
  readonly groups: readonly PageSectionGroup[]
  // The section on the screen.
  readonly children: ReactNode
}

function SectionLink({ to, text }: { to: NavTarget; text: string }) {
  const current = currentPage(to.current)
  // On a narrow page the links scroll, and the current one may lie outside.
  const [start, setStart] = useState(current !== undefined)
  function reveal(link: HTMLAnchorElement | null) {
    link?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    if (link) setStart(false)
  }
  return (
    <li className="shrink-0">
      <a
        ref={start ? reveal : undefined}
        href={to.href}
        onClick={followLink(to, null)}
        aria-current={current}
        data-current={current === undefined ? undefined : ''}
        className="flex h-control-md items-center rounded-sm px-2 text-muted-foreground hover:bg-accent hover:text-foreground data-current:bg-selected data-current:font-medium data-current:text-selected-foreground motion-safe:transition-colors motion-safe:duration-fast"
      >
        {text}
      </a>
    </li>
  )
}

function SectionGroup({ title, sections }: Omit<PageSectionGroup, 'id'>) {
  return (
    <div data-section-group="">
      <span
        aria-hidden="true"
        data-section-title=""
        className="h-control-sm items-center px-2 text-caption text-muted-foreground"
      >
        {title}
      </span>
      <ul aria-label={title} data-section-links="">
        {sections.map(({ id, text, to }) => (
          <SectionLink key={id} text={text} to={to} />
        ))}
      </ul>
    </div>
  )
}

// A page with many sections, one at a time. The links stand beside it, or above it when
// there is less space.
export function PageSections({ label, groups, children }: PageSectionsProps) {
  return (
    <div data-page-sections="">
      <div data-sections-frame="">
        <nav aria-label={label} data-sections-nav="">
          {groups.map(({ id, title, sections }) => (
            <SectionGroup key={id} title={title} sections={sections} />
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  )
}
