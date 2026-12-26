import { useMessages } from '@aster/i18n/work-items'
import {
  AmountChart,
  Block,
  Button,
  formatCalendarDate,
  MetricCards,
  PlainTable,
  type CalendarDate,
} from '@aster/ui'
import { useState } from 'react'
import type { TimePage } from './api'
import { cardsOf, daysOf } from './texts'

// The numbers of the period, and each of its days as a chart or as a table.
export function TimeSummary({
  overview,
  today,
  date,
}: {
  overview: TimePage
  today: CalendarDate
  date: (day: CalendarDate) => string
}) {
  const t = useMessages()
  const [asTable, setAsTable] = useState(false)
  const { points, rows, names, format, columns } = daysOf(t, overview, date)
  const title = t('myTimeDays')
  return (
    <>
      <MetricCards
        label={t('myTimeNumbers')}
        cards={cardsOf(t, overview, formatCalendarDate(today))}
      />
      <Block
        title={title}
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setAsTable(!asTable)
            }}
          >
            {t(asTable ? 'sprintAsChart' : 'sprintAsTable')}
          </Button>
        }
      >
        {asTable ? (
          <PlainTable label={title} columns={columns} rows={rows} />
        ) : (
          <AmountChart
            label={title}
            points={points}
            names={names}
            format={format}
          />
        )}
      </Block>
    </>
  )
}
