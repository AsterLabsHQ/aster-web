import {
  DateRangePicker,
  parseDateRange,
  DateRangeTrigger,
  Inline,
  Scope,
} from '@aster/ui'
import { useMessages } from '@aster/i18n/stories'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'
import { useState, type ComponentProps } from 'react'
import { useDateConfig } from './date-examples'
import { StoryLocale } from './story-locale'

type Args = {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
  locale: 'en' | 'zh-CN'
  single: boolean
}
function Example({ locale, single }: Pick<Args, 'locale' | 'single'>) {
  const t = useMessages()
  const config = useDateConfig(locale)
  const [anchor, setAnchor] =
    useState<ComponentProps<typeof DateRangePicker>['anchor']>(null)
  const [saved, setSaved] = useState({
    start: '2026-12-11',
    end: single ? '' : '2026-12-22',
  })
  const [draft, setDraft] = useState(saved)
  function save(value: typeof saved) {
    setSaved(value)
    setAnchor(null)
  }
  return (
    <>
      <Inline className="items-center gap-3">
        <DateRangeTrigger open={anchor !== null} onOpen={setAnchor}>
          {t('dateChoose')}
        </DateRangeTrigger>
        <output>
          {single
            ? t('timelineMilestoneName', {
                title: t('gridSchedule'),
                date: saved.start,
              })
            : t('timelineDateRange', {
                start: saved.start === '' ? t('gridBlank') : saved.start,
                end: saved.end === '' ? t('gridBlank') : saved.end,
              })}
        </output>
      </Inline>
      {anchor && (
        <DateRangePicker
          single={single}
          allowClear={!single}
          locale={locale}
          labels={config.labels}
          weekStartsOn={config.weekStartsOn}
          calendar={config.calendar}
          today={config.today}
          label={t('gridSchedule')}
          anchor={anchor}
          returnFocus
          startText={draft.start}
          endText={draft.end}
          onChange={(start, end, commit) => {
            setDraft({ start, end })
            if (commit) save({ start, end })
          }}
          onExit={(reason) => {
            const { error } = parseDateRange(
              draft.start,
              draft.end,
              config.labels,
            )
            if (reason === 'escape' || error !== undefined) {
              setDraft(saved)
              setAnchor(null)
            } else save(draft)
          }}
        />
      )}
    </>
  )
}
function DateExample({ theme, density, locale, single }: Args) {
  return (
    <StoryLocale locale={locale}>
      <Scope theme={theme} density={density}>
        <Example locale={locale} single={single} />
      </Scope>
    </StoryLocale>
  )
}
const meta = {
  title: 'UI/DateRangePicker',
  component: DateExample,
  args: { theme: 'light', density: 'comfortable', locale: 'en', single: false },
} satisfies Meta<typeof DateExample>
export default meta
export const Single: StoryObj<typeof meta> = {
  args: { single: true },
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button', { name: 'Choose dates' })
    await userEvent.click(trigger)
    const dialog = await canvas.findByRole('dialog', { name: 'Schedule' })
    const input = within(dialog).getByRole('textbox', { name: 'Schedule' })
    await waitFor(async () => {
      await expect(input).toHaveFocus()
    })
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}{ArrowRight} ')
    await expect(canvas.getByText(/milestone 2026-12-12/)).toBeVisible()
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}
export const Controlled: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button', { name: 'Choose dates' })
    await userEvent.click(trigger)
    const dialog = await canvas.findByRole('dialog', { name: 'Schedule' })
    const input = within(dialog).getByRole('textbox', { name: 'Start' })
    await waitFor(async () => {
      await expect(input).toHaveFocus()
    })
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await userEvent.keyboard('{ArrowRight}{Enter}{ArrowRight}{Enter}')
    await waitFor(async () => {
      await expect(canvas.getByText(/2026-12-12.*2026-12-13/)).toBeVisible()
    })
    await userEvent.click(trigger)
    const clear = await canvas.findByRole('button', { name: 'Clear' })
    await userEvent.click(clear)
    await expect(clear).toHaveAttribute('aria-disabled', 'true')
    await expect(canvas.getByRole('textbox', { name: 'Start' })).toHaveValue('')
    await userEvent.keyboard('{Escape}')
    await expect(canvas.getByText(/2026-12-12.*2026-12-13/)).toBeVisible()
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await canvas.findByRole('dialog', { name: 'Schedule' })
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(trigger).toHaveFocus()
  },
}
