import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'
import type {
  CalendarColumn,
  CalendarLine,
  CalendarSpan,
} from './calendar-places'

const days = cva('min-w-0', {
  variants: {
    column: {
      0: 'col-start-1',
      1: 'col-start-2',
      2: 'col-start-3',
      3: 'col-start-4',
      4: 'col-start-5',
      5: 'col-start-6',
      6: 'col-start-7',
    },
    span: {
      1: 'col-span-1',
      2: 'col-span-2',
      3: 'col-span-3',
      4: 'col-span-4',
      5: 'col-span-5',
      6: 'col-span-6',
      7: 'col-span-7',
    },
  },
})
const row = cva(
  'pointer-events-none relative z-sticky col-span-full col-start-1 grid grid-cols-7',
  {
    variants: {
      line: {
        days: 'row-start-1',
        0: 'row-start-2',
        1: 'row-start-3',
        2: 'row-start-4',
        3: 'row-start-5',
        4: 'row-start-6',
        5: 'row-start-7',
        6: 'row-start-8',
        7: 'row-start-9',
        8: 'row-start-10',
        9: 'row-start-11',
        10: 'row-start-12',
        11: 'row-start-13',
        12: 'row-start-14',
        13: 'row-start-15',
        14: 'row-start-16',
        15: 'row-start-17',
        16: 'row-start-18',
        17: 'row-start-19',
        18: 'row-start-20',
        19: 'row-start-21',
      },
    },
  },
)

// Puts its content on the days and the line of a week. Without a line it stands beside the numbers of the days.
// The rows of one line lie on top of each other, and only what they hold takes the pointer.
export function CalendarPlace({
  column,
  span = 1,
  line = 'days',
  children,
}: {
  column: CalendarColumn
  span?: CalendarSpan
  line?: CalendarLine | 'days'
  children: ReactNode
}) {
  return (
    <div className={row({ line })}>
      <div className={days({ column, span })}>{children}</div>
    </div>
  )
}

// The column of a day from top to bottom, behind everything else.
export function CalendarColumnPlace({
  column,
  children,
}: {
  column: CalendarColumn
  children: ReactNode
}) {
  return (
    <div className="pointer-events-none absolute inset-0 grid grid-cols-7">
      <div className={days({ column })}>{children}</div>
    </div>
  )
}
