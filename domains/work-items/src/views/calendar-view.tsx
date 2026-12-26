import {
  Calendar,
  type CalendarItem,
  type CalendarProps,
} from '@aster/calendar'
import { useMessages } from '@aster/i18n/work-items'
import { Tab, TabList, Tabs } from '@aster/ui'
import { useCalendarLabels } from '../calendar-labels'
import { useDateLabels } from '../dates'
import type { WorkItem } from '../types'
import { calendarScale, itemColor, statusColor } from '../view-display'
import type { DaysContext } from '../view-props'
import { ColorMenu } from './color-menu'
import { scheduleOf } from './schedule'

type Create = NonNullable<CalendarProps['onCreate']>

export default function CalendarView({ context }: { context: DaysContext }) {
  const { days, looks, locale, today, onCreate, schema } = context
  const { display, onDisplayChange } = context
  const scale = calendarScale(display)
  const color = display.color ?? statusColor
  const t = useMessages()
  const labels = useCalendarLabels(locale, today)
  const { weekStartsOn } = useDateLabels(locale)
  const schedule = scheduleOf(context, days.calendar)
  function shown(item: WorkItem): CalendarItem[] {
    const dates = schedule.days(item)
    if (typeof dates === 'string') return []
    const { id, title, type } = item
    return [
      {
        ...dates,
        id,
        title,
        type,
        color: itemColor(item, context, color)?.value,
        editable: schedule.editable(item),
        pending: schedule.pending(item),
      },
    ]
  }
  function create(...[on, current]: Parameters<Create>) {
    onCreate?.({ day: on }, { current })
  }
  return (
    <Calendar
      label={t('gridItemsTitle')}
      weekStartsOn={weekStartsOn}
      today={today}
      calendar={context.calendar}
      labels={labels}
      scale={scale}
      day={looks.day}
      onDayChange={(next) => {
        looks.change({ day: next })
      }}
      items={days.items.flatMap(shown)}
      loading={days.loading}
      onRangeChange={days.onRangeChange}
      opened={context.opened}
      onOpen={context.onOpen}
      onReschedule={schedule.save}
      onCreate={onCreate && create}
      toolbar={
        <>
          <Tabs
            variant="segmented"
            value={scale}
            onValueChange={(next) => {
              if (next === 'month' || next === 'week')
                onDisplayChange({ ...display, scale: next })
            }}
          >
            <TabList label={t('itemsScale')}>
              <Tab value="month">{t('timelineScaleMonth')}</Tab>
              <Tab value="week">{t('timelineScaleWeek')}</Tab>
            </TabList>
          </Tabs>
          <ColorMenu
            schema={schema}
            color={color}
            onChange={(next) => {
              onDisplayChange({ ...display, color: next })
            }}
          />
        </>
      }
      focusRef={context.focusRef}
    />
  )
}
