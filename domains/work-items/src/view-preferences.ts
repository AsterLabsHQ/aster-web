import type { CalendarDate } from '@aster/ui'
import { useState } from 'react'
import type { ChartPeriod } from './chart-period'

type Looks = {
  // The dates of the chart. Without them it reaches from the past into the future.
  readonly period: ChartPeriod | undefined
  // The day around which the calendar stands.
  readonly day: CalendarDate
}

// Where a person looks. It stays when the view changes, and no view saves it.
export function useLooks(today: CalendarDate) {
  const [value, setValue] = useState<Looks>({ period: undefined, day: today })
  return {
    ...value,
    change: (part: Partial<Looks>) => {
      setValue((old) => ({ ...old, ...part }))
    },
  }
}

export type ViewLooks = ReturnType<typeof useLooks>
