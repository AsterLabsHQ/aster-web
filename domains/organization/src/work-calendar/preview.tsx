import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-calendar'
import {
  CalendarMonth,
  Description,
  EmptyState,
  ErrorMessage,
  FormGroup,
  SearchSelect,
  Spinner,
  isWeekend,
  parseCalendarDate,
  type CalendarDate,
  type Choice,
} from '@aster/ui'
import type {
  CalendarInput,
  PreviewDay,
  PreviewRequest,
  RegionYear,
  WorkCalendarApi,
} from './api'
import { useCalendarPreview } from './data'
import { monthRequest } from './form'
import { ImportedDays, usePickerLabels } from './holidays'

const firstYear = 1970
const lastYear = 2100
export const canPreview = ({ year }: CalendarDate) =>
  year >= firstYear && year <= lastYear
function yearChoice(year: number): Choice {
  const label = String(year)
  return { kind: 'option', id: label, label }
}
const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) =>
  yearChoice(firstYear + index),
)

function monthDays(
  t: ReturnType<typeof useMessages>,
  days: readonly PreviewDay[],
) {
  const labels = {
    weekday: (day: PreviewDay) =>
      day.working
        ? t('workDay')
        : t(
            isWeekend(parseCalendarDate(day.date))
              ? 'workWeekend'
              : 'workWeekOff',
          ),
    rule: (day: PreviewDay) => t(day.working ? 'workExtraDay' : 'workExtraOff'),
    holiday: (day: PreviewDay) =>
      t(day.working ? 'workHolidayWorking' : 'workHolidayOff'),
  }
  return days.map((day) => ({
    date: day.date,
    off: !day.working,
    label: labels[day.source](day),
    detail: day.holidayName,
  }))
}

type View = {
  readonly api: WorkCalendarApi
  readonly month: CalendarDate
  readonly onMonth: (month: CalendarDate) => void
  readonly datasets: readonly RegionYear[]
}

function PreviewDays({
  api,
  month,
  onMonth,
  input,
  datasets,
}: View & { readonly input: PreviewRequest }) {
  const t = useMessages()
  const locale = useLocale()
  const first = locale === 'zh-CN' ? 1 : 0
  const answer = useCalendarPreview(api, input)
  const value = answer.state === 'ready' ? answer.value : undefined
  const preview = value === 'invalid' ? undefined : value
  const missing =
    preview?.holidayDataMissing === true ||
    preview?.missingHolidayYears?.includes(month.year) === true
  const source = datasets.find(
    (item) =>
      item.region === input.calendar.holidayRegion && item.year === month.year,
  )
  return (
    <>
      {answer.state === 'loading' && <Spinner label={t('placesLoading')} />}
      {answer.state === 'failed' && (
        <EmptyState
          alert
          icon="CircleAlert"
          title={t('workPreviewFailed')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      )}
      {value === 'invalid' && <ErrorMessage>{t('workInvalid')}</ErrorMessage>}
      {value === null && <ErrorMessage>{t('workForbidden')}</ErrorMessage>}
      {missing && (
        <ErrorMessage>
          {t('workMissingYear', { year: String(month.year) })}
        </ErrorMessage>
      )}
      <CalendarMonth
        locale={locale}
        month={month}
        weekStartsOn={first}
        days={monthDays(t, preview?.days ?? [])}
        previousLabel={t('datePrevious')}
        nextLabel={t('dateNext')}
        firstYear={firstYear}
        lastYear={lastYear}
        onMonthChange={onMonth}
      />
      {!missing && source && (
        <ImportedDays
          api={api}
          source={source}
          first={input.startDate}
          last={input.endDate}
        />
      )}
    </>
  )
}

export function CalendarPreview({
  api,
  month,
  onMonth,
  calendar,
  datasets,
}: View & { readonly calendar: CalendarInput | undefined }) {
  const t = useMessages()
  const labels = usePickerLabels()
  return (
    <FormGroup label={t('workPreview')}>
      <SearchSelect
        label={t('workYear')}
        placeholder={t('workYear')}
        labels={labels}
        items={years}
        value={yearChoice(month.year)}
        onValueChange={(year) => {
          if (year) onMonth({ ...month, year: Number(year.id), day: 1 })
        }}
      />
      {calendar ? (
        <PreviewDays
          api={api}
          month={month}
          onMonth={onMonth}
          datasets={datasets}
          input={monthRequest(calendar, month)}
        />
      ) : (
        <Description>{t('workCorrectDraft')}</Description>
      )}
    </FormGroup>
  )
}
