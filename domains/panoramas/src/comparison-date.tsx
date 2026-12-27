import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/panoramas'
import {
  DateField,
  formatCalendarDate,
  isWeekend,
  parseCalendarDate,
} from '@aster/ui'
import { useState, type ComponentProps } from 'react'

export function ComparisonDate({
  label,
  focus,
  input,
  form,
  onChange,
}: {
  label: string
  focus?: object | undefined
  input: string
  form?: { error: string | undefined }
  onChange: (text: string) => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const props: ComponentProps<typeof DateField> = {
    label,
    single: true,
    allowClear: true,
    focusRequest: focus,
    placeholder: t('datePlaceholder'),
    formatRange: (start, end) => t('timelineDateRange', { start, end }),
    dates: {
      locale,
      today,
      weekStartsOn: locale === 'en' ? 0 : 1,
      calendar: { isNonWorking: isWeekend },
      labels: {
        startLabel: t('dateStart'),
        endLabel: t('dateEnd'),
        placeholder: t('datePlaceholder'),
        previousMonthLabel: t('datePrevious'),
        nextMonthLabel: t('dateNext'),
        clearLabel: t('dateClear'),
        invalidDateText: t('dateInvalid'),
        invalidOrderText: t('dateOrder'),
        todayLabel: t('timelineToday'),
        inRangeLabel: t('dateIncluded'),
        nonWorkingLabel: t('dateNonWorking'),
      },
    },
    start: input === '' ? undefined : parseCalendarDate(input),
    end: undefined,
    onChange: (date) => {
      onChange(date ? formatCalendarDate(date) : '')
    },
  }
  return form ? <DateField {...props} form={form} /> : <DateField {...props} />
}
