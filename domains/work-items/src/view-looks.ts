import type { CalendarScale } from '@aster/calendar'
import type { TimelineScale } from '@aster/timeline'
import type { CalendarDate } from '@aster/ui'
import { useState } from 'react'
import type { ChartPeriod } from './chart-period'

export type ChartLook = {
  readonly scale: TimelineScale
  // Without one the chart reaches from the past into the future.
  readonly period: ChartPeriod | undefined
  readonly barColor: 'type' | 'status'
}

export type CalendarLook = {
  readonly scale: CalendarScale
  readonly day: CalendarDate
}

export type Look<Value> = {
  readonly value: Value
  readonly change: (part: Partial<Value>) => void
}

function useLook<Value extends object>(first: Value): Look<Value> {
  const [value, setValue] = useState(first)
  return {
    value,
    change: (part) => {
      setValue((old) => ({ ...old, ...part }))
    },
  }
}

// How a person looks at the items in the views that offer a choice. It stays when the view changes.
export function useLooks(today: CalendarDate) {
  return {
    chart: useLook<ChartLook>({
      scale: 'day',
      period: undefined,
      barColor: 'type',
    }),
    days: useLook<CalendarLook>({ scale: 'month', day: today }),
  }
}

export type ViewLooks = ReturnType<typeof useLooks>
