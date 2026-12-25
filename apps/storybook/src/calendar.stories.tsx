import {
  Calendar as WorkCalendar,
  type CalendarItem,
  type CalendarScale,
} from '@aster/calendar'
import { useMessages } from '@aster/i18n/stories'
import {
  addDays,
  formatCalendarDate,
  Scope,
  Tab,
  TabList,
  Tabs,
  ViewFrame,
  type CalendarDate,
} from '@aster/ui'
import { useCalendarLabels } from '@aster/work-items'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { useDateConfig } from './date-examples'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

type Args = FormArgs & {
  scale: CalendarScale
  loading: boolean
  // Nobody may change anything.
  locked: boolean
  narrow: boolean
}

const first = { year: 2026, month: 12, day: 1 }
// The first day counted from 1 December, how many days, the kind and the status.
const plan = [
  [-1, 4, 'requirement', 0],
  [2, 1, 'task', 1],
  [2, 3, 'defect', 0],
  [7, 5, 'requirement', 1],
  [8, 2, 'task', 2],
  [9, 1, 'defect', 1],
  [9, 1, 'task', 0],
  [9, 3, 'task', 0],
  [9, 1, 'topic', 2],
  [9, 1, 'task', 1],
  [11, 6, 'version', 0],
  [16, 1, 'task', 1],
  [17, 1, 'defect', 0],
  [17, 9, 'iteration', 1],
  [21, 2, 'task', 0],
  [24, 1, 'task', 0],
  [28, 5, 'requirement', 0],
  [30, 1, 'task', 0],
] as const

function useItems(locked: boolean) {
  const t = useMessages()
  const titles = [
    t('boardTitle'),
    t('formLongTitle'),
    t('activityItemTitle'),
    t('boardLongTitle'),
  ]
  const statuses = [
    { label: t('gridPlanned'), hue: 'gray' },
    { label: t('gridInProgress'), hue: 'blue' },
    { label: t('gridDone'), hue: 'green' },
  ] as const
  const [moved, setMoved] = useState<
    ReadonlyMap<string, { start: CalendarDate; end: CalendarDate }>
  >(new Map())
  const items = plan.map(([from, days, type, status], index): CalendarItem => {
    const id = 'item-' + String(index)
    const start = addDays(first, from)
    return {
      id,
      title: titles.at(index % titles.length) ?? id,
      type,
      status: statuses.at(status),
      start,
      end: addDays(start, days - 1),
      editable: !locked && index !== 3,
      pending: index === 12,
      ...moved.get(id),
    }
  })
  function move(id: string, start: CalendarDate, end: CalendarDate) {
    setMoved((all) => new Map(all).set(id, { start, end }))
  }
  return { items, move }
}

function View({ settings }: { settings: Args }) {
  const { locale, scale: initial, loading, locked, narrow } = settings
  const t = useMessages()
  const dates = useDateConfig(locale)
  const labels = useCalendarLabels(locale, dates.today)
  const { items, move } = useItems(locked)
  const [day, setDay] = useState(dates.today)
  const [scale, setScale] = useState(initial)
  const [opened, setOpened] = useState<string>()
  const [created, setCreated] = useState<CalendarDate>()
  const [range, setRange] = useState<{ from: CalendarDate; to: CalendarDate }>()
  return (
    <ViewFrame narrow={narrow} toolbar={undefined}>
      <WorkCalendar
        label={t('gridItemsTitle')}
        weekStartsOn={dates.weekStartsOn}
        today={dates.today}
        calendar={dates.calendar}
        labels={labels}
        scale={scale}
        day={day}
        onDayChange={setDay}
        items={items}
        loading={loading}
        onRangeChange={(from, to) => {
          setRange({ from, to })
        }}
        opened={opened}
        onOpen={setOpened}
        onReschedule={locked ? undefined : move}
        onCreate={locked ? undefined : setCreated}
        toolbar={
          <Tabs
            variant="segmented"
            value={scale}
            onValueChange={(next) => {
              if (next === 'month' || next === 'week') setScale(next)
            }}
          >
            <TabList label={t('itemsScale')}>
              <Tab value="month">{t('timelineScaleMonth')}</Tab>
              <Tab value="week">{t('timelineScaleWeek')}</Tab>
            </TabList>
          </Tabs>
        }
      />
      <output data-testid="range">
        {' '}
        {range &&
          t('timelineDateRange', {
            start: formatCalendarDate(range.from),
            end: formatCalendarDate(range.to),
          })}
      </output>
      <output data-testid="created">
        {' '}
        {created && t('viewDate', { date: formatCalendarDate(created) })}
      </output>
    </ViewFrame>
  )
}

function Example(args: Args) {
  return (
    <StoryLocale key={args.locale} locale={args.locale}>
      <Scope theme={args.theme} density={args.density}>
        <View key={args.scale} settings={args} />
      </Scope>
    </StoryLocale>
  )
}

const meta = {
  title: 'UI/Calendar',
  parameters: { layout: 'fullscreen' },
  component: Example,
  args: {
    ...formArgs,
    scale: 'month',
    loading: false,
    locked: false,
    narrow: false,
  },
} satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

export const Month: Story = {}
export const Week: Story = { args: { scale: 'week' } }
export const Loading: Story = { args: { loading: true } }
export const Locked: Story = { args: { locked: true } }
export const Narrow: Story = { args: { narrow: true } }

export const Keys: Story = {
  play: async ({ canvas, userEvent }) => {
    const day = (name: RegExp) => canvas.findByRole('button', { name })
    const range = await canvas.findByTestId('range')
    await expect(range).toHaveTextContent('2026-11-29 → 2027-01-02')
    // One day is a stop for the Tab key: the current one.
    const today = await day(/^Friday, December 18, 2026, /)
    await expect(today).toHaveAttribute('aria-current', 'date')
    await userEvent.click(await day(/^Today$/))
    await userEvent.tab()
    await expect(today).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}{Home}')
    await expect(await day(/^Sunday, December 6, 2026, /)).toHaveFocus()
    await userEvent.keyboard('{End}{ArrowDown}{ArrowDown}{ArrowDown}')
    // The page follows the day.
    await userEvent.keyboard('{ArrowRight}')
    await expect(await day(/^Sunday, January 3, 2027, /)).toHaveFocus()
    await expect(range).toHaveTextContent('2026-12-27 → 2027-02-06')
    await userEvent.keyboard('{PageUp}')
    const third = await day(/^Thursday, December 3, 2026, 3 work items$/)
    await expect(third).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    const list = await canvas.findByRole('dialog')
    await expect(within(list).getAllByRole('button')).toHaveLength(4)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(third).toHaveFocus())
    // A page of a week is a week.
    await userEvent.click(await canvas.findByRole('tab', { name: 'Week' }))
    await expect(range).toHaveTextContent('2026-11-29 → 2026-12-05')
    await userEvent.click(await day(/^Later dates$/))
    await expect(range).toHaveTextContent('2026-12-06 → 2026-12-12')
    await day(/^Thursday, December 10, 2026, /)
  },
}
