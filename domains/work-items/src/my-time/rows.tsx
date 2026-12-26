import type { useMessages } from '@aster/i18n/work-items'
import {
  parseCalendarDate,
  type CalendarDate,
  type GroupedLinkListProps,
  type NavTarget,
} from '@aster/ui'
import { Clock } from '@aster/ui/icons'
import { formatDuration } from '../work-time/texts'
import type { TimeEntry, TimePage } from './api'
import { byDay } from './days'

export function entryGroups(
  t: ReturnType<typeof useMessages>,
  pages: readonly TimePage[],
  date: (day: CalendarDate) => string,
  linkTo: (entry: TimeEntry) => NavTarget | undefined,
): GroupedLinkListProps['groups'] {
  return byDay(pages).map(({ date: day, entries, minutes }) => ({
    id: day,
    title: date(parseCalendarDate(day)),
    count: minutes === undefined ? undefined : formatDuration(t, minutes),
    rows: entries.map((entry) => {
      const { id, projectName, recordTitle, description, nodeId } = entry
      const duration = formatDuration(t, entry.minutes)
      const facts: string[] = [projectName]
      if (nodeId !== undefined) facts.push(t('myTimeOnNode'))
      if (description !== undefined && description !== '')
        facts.push(description)
      return {
        id,
        to: linkTo(entry),
        mark: <Clock />,
        title: recordTitle,
        finished: false,
        facts,
        end: { text: duration, full: duration, tone: 'quiet' },
        hint: [...facts, duration].reduce(
          (value, summary) => t('timelineLinkSummary', { value, summary }),
          recordTitle,
        ),
      }
    }),
  }))
}
