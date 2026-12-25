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
import type { DaysContext } from '../view-props'
import { scheduleOf } from './schedule'

type Create = NonNullable<CalendarProps['onCreate']>

export default function CalendarView({ context }: { context: DaysContext }) {
  const { days, schema, looks, locale, today, onCreate } = context
  const { scale, day } = looks.days.value
  const t = useMessages()
  const labels = useCalendarLabels(today)
  const { weekStartsOn } = useDateLabels(locale)
  const schedule = scheduleOf(context)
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
        status: schema.statuses.find((status) => status.id === item.status),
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
      locale={locale}
      weekStartsOn={weekStartsOn}
      today={today}
      calendar={context.calendar}
      labels={labels}
      scale={scale}
      day={day}
      onDayChange={(next) => {
        looks.days.change({ day: next })
      }}
      items={days.items.flatMap(shown)}
      loading={days.loading}
      onRangeChange={days.onRangeChange}
      opened={context.opened}
      onOpen={context.onOpen}
      onReschedule={schedule.save}
      onCreate={onCreate && create}
      toolbar={
        <Tabs
          variant="segmented"
          value={scale}
          onValueChange={(next) => {
            if (next === 'month' || next === 'week')
              looks.days.change({ scale: next })
          }}
        >
          <TabList label={t('itemsScale')}>
            <Tab value="month">{t('timelineScaleMonth')}</Tab>
            <Tab value="week">{t('timelineScaleWeek')}</Tab>
          </TabList>
        </Tabs>
      }
      focusRef={context.focusRef}
    />
  )
}
