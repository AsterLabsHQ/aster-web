import { useMessages } from '@aster/i18n/stories'
import {
  CalendarMonth,
  CalendarPreviewLayout,
  Description,
  Scope,
  daysInMonth,
  formatCalendarDate,
  isWeekend,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, within } from 'storybook/test'
import { StoryLocale } from './story-locale'

type Args = {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
  locale: 'en' | 'zh-CN'
}

function Preview({ locale }: Pick<Args, 'locale'>) {
  const t = useMessages()
  const [month, show] = useState({ year: 2026, month: 5, day: 1 })
  const first = locale === 'en' ? 0 : 1
  const days = Array.from(
    { length: daysInMonth(month.year, month.month) },
    (_, index) => {
      const date = { ...month, day: index + 1 }
      const iso = formatCalendarDate(date)
      if (iso === '2026-05-01')
        return {
          date: iso,
          label: t('workHolidayOff'),
          detail: t('monthHolidayExample'),
          off: true,
        }
      if (iso === '2026-05-02')
        return { date: iso, label: t('workExtraDay'), off: false }
      const off = isWeekend(date)
      return { date: iso, label: t(off ? 'workWeekend' : 'workDay'), off }
    },
  )
  return (
    <CalendarPreviewLayout
      preview={
        <CalendarMonth
          locale={locale}
          weekStartsOn={first}
          days={days}
          month={month}
          previousLabel={t('datePrevious')}
          nextLabel={t('dateNext')}
          firstYear={2025}
          lastYear={2027}
          onMonthChange={show}
        />
      }
    >
      <Description>{t('monthExplanation')}</Description>
    </CalendarPreviewLayout>
  )
}

function Example({ theme, density, locale }: Args) {
  return (
    <StoryLocale locale={locale}>
      <Scope theme={theme} density={density}>
        <Preview locale={locale} />
      </Scope>
    </StoryLocale>
  )
}
const meta = {
  title: 'UI/CalendarMonth',
  component: Example,
  args: { theme: 'light', density: 'comfortable', locale: 'en' },
} satisfies Meta<typeof Example>
export default meta
export const Light: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    const month = within(canvas.getByRole('grid', { name: 'May 2026' }))
    await userEvent.click(
      month.getByRole('button', { name: /May 1, 2026.*Holiday.*Labor Day/ }),
    )
    await userEvent.keyboard('{ArrowRight}')
    await expect(
      month.getByRole('button', { name: /May 2, 2026.*Rule.*Working/ }),
    ).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(
      month.getByRole('button', { name: /May 9, 2026.*Weekend/ }),
    ).toHaveFocus()
    await userEvent.click(canvas.getByRole('button', { name: 'Next month' }))
    await expect(canvas.getByRole('grid', { name: 'June 2026' })).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: 'Previous month' }),
    )
    await expect(
      canvas.getByRole('button', { name: /May 1, 2026.*Labor Day/ }),
    ).toBeVisible()
  },
}
export const Dark: StoryObj<typeof meta> = {
  args: { theme: 'dark', density: 'compact', locale: 'zh-CN' },
}
