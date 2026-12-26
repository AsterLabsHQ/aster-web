import { useMessages, type Message } from '@aster/i18n/work-items'
import { timelineScales, type TimelineScale } from '@aster/timeline'
import {
  diffDays,
  Menu,
  MenuGroup,
  MenuRadioGroup,
  MenuRadioItem,
  parseCalendarDate,
  RangeControl,
  StepSlider,
} from '@aster/ui'
import { useDateLabels, useDateTexts } from '../dates'
import type { ChartLook, Look } from '../view-preferences'
import type { ViewContext } from '../view-props'
import {
  chartPeriods,
  fittingScale,
  longestPeriod,
  movePeriod,
} from '../chart-period'

const scaleNames: Record<TimelineScale, Message> = {
  day: 'timelineScaleDay',
  week: 'timelineScaleWeek',
  month: 'timelineScaleMonth',
  'two-months': 'timelineScaleTwoMonths',
  quarter: 'timelineScaleQuarter',
  'half-year': 'timelineScaleHalfYear',
  year: 'timelineScaleYear',
}
const periodNames = {
  week: 'chartWeek',
  twoWeeks: 'chartTwoWeeks',
  month: 'chartMonth',
  twoMonths: 'chartTwoMonths',
  nextTwoWeeks: 'chartNextTwoWeeks',
  nextTwoMonths: 'chartNextTwoMonths',
  nextYear: 'chartNextYear',
} as const satisfies Record<
  ReturnType<typeof chartPeriods>[number]['id'],
  Message
>
// From far away to close by.
const zoom = timelineScales.toReversed()

type ChartChange = (
  change: Partial<Pick<ChartLook, 'scale' | 'period'>>,
) => void

// The dates that the chart shows. A new range brings the scale that fits it.
export function PeriodControl({
  locale,
  today,
  calendar,
  period,
  placeholder,
  most,
  onChange,
}: Pick<ViewContext, 'locale' | 'today' | 'calendar'> &
  Pick<ChartLook, 'period'> & {
    placeholder: string
    // The longest range, and what to say about a longer one.
    most: { readonly days: number; readonly text: string }
    onChange: ChartChange
  }) {
  const t = useMessages()
  const dates = useDateLabels(locale)
  const { range } = useDateTexts(today)
  return (
    <RangeControl
      label={t('chartPeriod')}
      placeholder={placeholder}
      previousLabel={t('chartPrevious')}
      nextLabel={t('chartNext')}
      clearLabel={t('chartClear')}
      formatRange={(start, end) =>
        range(parseCalendarDate(start), parseCalendarDate(end))
      }
      dates={{ ...dates, today, calendar }}
      presets={{
        label: t('chartPresets'),
        items: chartPeriods(today, dates.weekStartsOn).map((one) => ({
          ...one,
          label: t(periodNames[one.id]),
        })),
      }}
      value={period}
      onChange={(next) => {
        onChange(
          next ? { period: next, scale: fittingScale(next) } : { period: next },
        )
      }}
      onStep={(steps) => {
        const next = period && movePeriod(period, steps)
        if (next) onChange({ period: next })
      }}
      refuse={(start, end) =>
        diffDays(start, end) >= most.days ? most.text : undefined
      }
    />
  )
}

export function ZoomSlider({
  scale,
  onChange,
}: Pick<ChartLook, 'scale'> & { onChange: ChartChange }) {
  const t = useMessages()
  return (
    <StepSlider
      label={t('itemsScale')}
      lessLabel={t('chartZoomOut')}
      moreLabel={t('chartZoomIn')}
      options={zoom.map((value) => ({ value, label: t(scaleNames[value]) }))}
      value={scale}
      onValueChange={(next) => {
        const chosen = zoom.find((one) => one === next)
        if (chosen) onChange({ scale: chosen })
      }}
    />
  )
}

// What the Gantt chart shows: the dates, how close, and in which colors.
export function ChartToolbar({
  locale,
  today,
  calendar,
  look: { value, change },
}: Pick<ViewContext, 'locale' | 'today' | 'calendar'> & {
  readonly look: Look<ChartLook>
}) {
  const { scale, period, barColor } = value
  const t = useMessages()
  const display = t('chartDisplay')
  return (
    <>
      <PeriodControl
        locale={locale}
        today={today}
        calendar={calendar}
        period={period}
        placeholder={t('chartAllDates')}
        most={{
          days: longestPeriod.days,
          text: t('chartTooLong', { count: longestPeriod.years }),
        }}
        onChange={change}
      />
      <ZoomSlider scale={scale} onChange={change} />
      <Menu
        label={display}
        trigger={{
          label: display,
          variant: 'ghost',
          size: 'sm',
          trailingIcon: 'ChevronDown',
        }}
      >
        <MenuGroup label={t('chartBars')}>
          <MenuRadioGroup label={t('chartBars')} value={barColor}>
            <MenuRadioItem
              value="type"
              onSelect={() => {
                change({ barColor: 'type' })
              }}
            >
              {t('chartContentFirst')}
            </MenuRadioItem>
            <MenuRadioItem
              value="status"
              onSelect={() => {
                change({ barColor: 'status' })
              }}
            >
              {t('chartColorFirst')}
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuGroup>
      </Menu>
    </>
  )
}
