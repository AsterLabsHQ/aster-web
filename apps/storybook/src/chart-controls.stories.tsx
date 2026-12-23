import { useMessages } from '@aster/i18n/stories'
import {
  addDays,
  diffDays,
  RangeControl,
  StepSlider,
  type RangeControlProps,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, within } from 'storybook/test'
import { useDateConfig } from './date-examples'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function december(day: number) {
  return { year: 2026, month: 12, day }
}

function Dates({ locale }: Pick<FormArgs, 'locale'>) {
  const t = useMessages()
  const config = useDateConfig(locale)
  const [value, setValue] = useState<RangeControlProps['value']>()
  return (
    <RangeControl
      label={t('chartPeriod')}
      placeholder={t('chartAllDates')}
      previousLabel={t('chartPrevious')}
      nextLabel={t('chartNext')}
      clearLabel={t('chartClear')}
      formatRange={(start, end) => t('timelineDateRange', { start, end })}
      dates={config}
      presets={{
        label: t('chartPresets'),
        items: [
          {
            id: 'week',
            label: t('chartWeek'),
            start: december(14),
            end: december(20),
          },
          {
            id: 'month',
            label: t('chartMonth'),
            start: december(1),
            end: december(31),
          },
        ],
      }}
      value={value}
      onChange={setValue}
      onStep={(steps) => {
        if (!value) return
        const days = steps * (diffDays(value.start, value.end) + 1)
        setValue({
          start: addDays(value.start, days),
          end: addDays(value.end, days),
        })
      }}
      refuse={(start, end) =>
        diffDays(start, end) > 366 ? t('chartTooLong', { count: 1 }) : undefined
      }
    />
  )
}

function Zoom() {
  const t = useMessages()
  const [value, setValue] = useState('week')
  return (
    <StepSlider
      label={t('itemsScale')}
      lessLabel={t('chartZoomOut')}
      moreLabel={t('chartZoomIn')}
      options={[
        { value: 'month', label: t('timelineScaleMonth') },
        { value: 'week', label: t('timelineScaleWeek') },
        { value: 'day', label: t('timelineScaleDay') },
      ]}
      value={value}
      onValueChange={setValue}
    />
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <Dates locale={settings.locale} />
      <Zoom />
    </FormExample>
  )
}

const meta = {
  title: 'UI/Chart controls',
  parameters: { layout: 'fullscreen' },
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

export const Dated: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const button = (name: string | RegExp) =>
      canvas.findByRole('button', { name })
    await userEvent.click(await button('Dates All dates'))
    const dialog = await canvas.findByRole('dialog', { name: 'Dates' })
    const start = within(dialog).getByRole('textbox', { name: 'Start' })
    const end = within(dialog).getByRole('textbox', { name: 'End' })
    // One date is not enough: the picker asks for the other one.
    await userEvent.type(end, '2026-12-31{Enter}')
    await expect(start).toHaveFocus()
    // Too long: the reason stays until the dates fit.
    await userEvent.keyboard('2020-01-01{Enter}')
    await expect(
      within(dialog).getByText('Choose at most 1 year'),
    ).toBeVisible()
    // The ready dates stand before the first field, one stop for all of them.
    await userEvent.click(start)
    await userEvent.tab({ shift: true })
    const week = within(dialog).getByRole('button', { name: 'This week' })
    await expect(week).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowUp}{Enter}')
    const chosen = await button('Dates 2026-12-14 → 2026-12-20')
    await expect(canvas.queryByRole('dialog')).toBeNull()
    await userEvent.click(await button('Later dates'))
    await button('Dates 2026-12-21 → 2026-12-27')
    await userEvent.click(await button('Earlier dates'))
    await expect(chosen).toBeVisible()
    await userEvent.click(await button('Show all dates'))
    await expect(await button('Dates All dates')).toHaveFocus()
    await expect(canvasElement).toBeVisible()
  },
}

export const Zoomed: Story = {
  play: async ({ canvas, userEvent }) => {
    const slider = await canvas.findByRole('slider', { name: 'Time scale' })
    await expect(slider).toHaveAttribute('aria-valuetext', 'Week')
    const button = (name: string) => canvas.getByRole('button', { name })
    await userEvent.click(button('Zoom in'))
    await expect(slider).toHaveAttribute('aria-valuetext', 'Day')
    await expect(button('Zoom in')).toBeDisabled()
    // The slider goes on from there.
    await expect(slider).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}')
    await expect(slider).toHaveAttribute('aria-valuetext', 'Month')
    await expect(button('Zoom out')).toBeDisabled()
  },
}
