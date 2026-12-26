import { useMessages } from '@aster/i18n/work-items'
import type { TimelineScale } from '@aster/timeline'
import { longestPeriod } from '../chart-period'
import type { ViewContext } from '../view-props'
import { PeriodControl, ZoomSlider, type ChartLook } from './chart-controls'
import { ColorMenu } from './color-menu'

// What the Gantt chart shows: the dates, how close, and in which colors.
export function ChartToolbar({
  context: { locale, today, calendar, schema, looks, display, onDisplayChange },
  scale,
}: {
  context: ViewContext
  scale: TimelineScale
}) {
  const t = useMessages()
  function change({ scale: next, ...dates }: Partial<ChartLook>) {
    if ('period' in dates) looks.change(dates)
    if (next) onDisplayChange({ ...display, scale: next })
  }
  return (
    <>
      <PeriodControl
        locale={locale}
        today={today}
        calendar={calendar}
        period={looks.period}
        placeholder={t('chartAllDates')}
        most={{
          days: longestPeriod.days,
          text: t('chartTooLong', { count: longestPeriod.years }),
        }}
        onChange={change}
      />
      <ZoomSlider scale={scale} onChange={change} />
      <ColorMenu
        plain
        schema={schema}
        color={display.color}
        onChange={(color) => {
          onDisplayChange({ ...display, color })
        }}
      />
    </>
  )
}
