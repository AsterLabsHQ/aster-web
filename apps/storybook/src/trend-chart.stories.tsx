import { useMessages } from '@aster/i18n/stories'
import {
  FactLine,
  MetricCards,
  PlainTable,
  ProgressBar,
  Stack,
  Tag,
  TrendChart,
} from '@aster/ui'
import { ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { FormExample } from './form-examples'
import { trendExample } from './trend-example'

function Trend() {
  const t = useMessages()
  const { points, lines, guide, format, columns, rows, cards } = trendExample(t)
  return (
    <Stack className="gap-6">
      <FactLine
        mark={<Tag hue="blue">{t('sprintActive')}</Tag>}
        facts={[t('activityDueOld'), t('sprintLeft', { count: 4 })]}
      />
      <ProgressBar value={9} max={14} />
      <MetricCards label={t('sprintNumbers')} cards={cards} />
      <TrendChart
        label={t('sprintBurndown')}
        points={points}
        lines={lines}
        guide={guide}
        format={format}
      />
      <PlainTable label={t('sprintBurndown')} columns={columns} rows={rows} />
    </Stack>
  )
}

function Example() {
  return (
    <ThemePair>
      <FormExample
        settings={{ theme: 'light', locale: 'en', density: 'comfortable' }}
        width="sheet"
      >
        <Trend />
      </FormExample>
      <FormExample
        settings={{ theme: 'dark', locale: 'zh-CN', density: 'compact' }}
        width="control"
      >
        <Trend />
      </FormExample>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/TrendChart',
  component: Example,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Example>
export default meta

export const Numbers: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    const chart = canvas.getByRole('img', { name: 'Burndown' })
    // It is drawn once its size is known.
    await waitFor(async () => {
      await expect(chart).not.toBeEmptyDOMElement()
    })
    const table = canvas.getByRole('table', { name: 'Burndown' })
    await expect(table).toHaveTextContent('Unknown')
    await expect(
      canvas.getAllByRole('rowheader', { name: '8' })[0],
    ).toBeVisible()
  },
}
