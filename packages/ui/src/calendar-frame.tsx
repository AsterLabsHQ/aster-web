import { Fragment, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { Button } from './controls'
import { IconButton } from './icon-button'
import { Spinner } from './spinner'

type Navigation = {
  title: string
  previousLabel: string
  nextLabel: string
  onPrevious: (() => void) | undefined
  onNext: (() => void) | undefined
}

export function CalendarNavigation({
  title,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
}: Navigation) {
  return (
    <>
      <div className="flex items-center">
        <IconButton
          icon="ChevronLeft"
          label={previousLabel}
          onClick={onPrevious}
          disabled={!onPrevious}
          keepsFocus
        />
        <IconButton
          icon="ChevronRight"
          label={nextLabel}
          onClick={onNext}
          disabled={!onNext}
          keepsFocus
        />
      </div>
      <output className="text-title-sm">{title}</output>
    </>
  )
}

// The days of a month or a week, with the steps to other ones above them.
export function CalendarFrame({
  label,
  title,
  previousLabel,
  nextLabel,
  todayLabel,
  busyLabel,
  toolbar,
  weekdays,
  bodyRef,
  lineRef,
  numberRef,
  onPrevious,
  onNext,
  onToday,
  onKeyDown,
  children,
}: {
  label: string
  title: string
  previousLabel: string
  nextLabel: string
  todayLabel: string
  // Set while some of the items are not here yet.
  busyLabel?: string | undefined
  toolbar?: ReactNode
  weekdays: readonly { readonly name: string; readonly text: string }[]
  bodyRef: (node: HTMLElement | null) => void
  // The height of one line of bars, and of the numbers of the days.
  lineRef: Ref<HTMLDivElement>
  numberRef: Ref<HTMLDivElement>
  onPrevious: () => void
  onNext: () => void
  onToday: () => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  children: ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col rounded-md border border-border bg-card">
      <div aria-hidden="true" className="sr-only">
        <div ref={lineRef} className="pb-0.5">
          <div className="h-control-xs" />
        </div>
        <div ref={numberRef} className="h-8" />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <CalendarNavigation
          title={title}
          previousLabel={previousLabel}
          nextLabel={nextLabel}
          onPrevious={onPrevious}
          onNext={onNext}
        />
        {busyLabel !== undefined && <Spinner label={busyLabel} />}
        <div className="ml-auto flex items-center gap-2">
          {toolbar}
          <Button variant="outline" size="sm" onClick={onToday}>
            {todayLabel}
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table
          role="grid"
          onKeyDown={onKeyDown}
          aria-label={label + ' ' + title}
          aria-busy={busyLabel !== undefined}
          className="flex h-full min-w-120 flex-col"
        >
          <thead className="block">
            <tr className="grid grid-cols-7">
              {weekdays.map((day, index) => (
                <Fragment key={index}>
                  <th
                    aria-label={day.name}
                    className="px-2 py-1 text-left text-caption font-normal text-muted-foreground"
                  >
                    {day.text}
                  </th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody ref={bodyRef} className="grid min-h-0 flex-1 auto-rows-fr">
            {children}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function CalendarWeek({ children }: { children: ReactNode }) {
  return (
    <tr className="relative isolate grid min-h-28 grid-cols-7 content-start border-t border-border-subtle">
      {children}
    </tr>
  )
}
