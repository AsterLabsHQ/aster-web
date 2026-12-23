import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Grid, MetricCard, Scope, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

function MetricCardExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const format = (value: number) => t('metricNumber', { value })
  const [selected, setSelected] = useState('')
  const title = t('foundationPanel', {
    section: t('metrics'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Grid className="gap-3">
            <MetricCard label={t('metricTotal')} value={1248} format={format} />
            <MetricCard
              label={t('metricOverdue')}
              value={14}
              format={format}
              tone="risk"
            />
            <MetricCard
              label={t('metricCompletion')}
              value={86}
              format={(value) => t('metricPercent', { value })}
            />
          </Grid>
          <Grid className="gap-3">
            <MetricCard
              label={t('metricTotal')}
              value={1248}
              format={format}
              onSelect={() => {
                setSelected(t('metricTotal'))
              }}
            />
            <MetricCard
              label={t('metricOverdue')}
              value={14}
              format={format}
              tone="risk"
              onSelect={() => {
                setSelected(t('metricOverdue'))
              }}
            />
          </Grid>
          <output>
            {selected.length > 0
              ? t('metricFilterActive', { label: selected })
              : t('metricFilterNone')}
          </output>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <MetricCardExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <MetricCardExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/MetricCard',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getAllByText('86%')).toHaveLength(2)
    for (const [overdue, total, overdueOutput, totalOutput] of [
      [
        /Overdue/,
        /Total items/,
        'Active filter: Overdue',
        'Active filter: Total items',
      ],
      [/已逾期/, /全部工作项/, '当前筛选：已逾期', '当前筛选：全部工作项'],
    ] as const) {
      const riskButton = canvas.getByRole('button', { name: overdue })
      await userEvent.click(riskButton)
      await expect(canvas.getByText(overdueOutput)).toBeVisible()

      const totalButton = canvas.getByRole('button', { name: total })
      await expect(totalButton).toHaveTextContent('1,248')
      await userEvent.click(totalButton)
      await expect(canvas.getByText(totalOutput)).toBeVisible()
    }
  },
}
