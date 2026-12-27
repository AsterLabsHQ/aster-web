import { useMessages } from '@aster/i18n/stories'
import { Block, MetricChart, MetricGrid, MetricTile } from '@aster/ui'
import { useSamples } from './metric-example'
import { ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, within, waitFor } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Gallery({ extremes = false }: { extremes?: boolean }) {
  const t = useMessages()
  const samples = useSamples(extremes)
  const [picked, setPicked] = useState('')
  const format = (value: number) => t('metricNumber', { value })
  const labels = {
    category: t('metricExampleCategory'),
    other: t('metricExampleOther'),
    empty: t('metricExampleEmpty'),
    missing: t('metricExampleMissing'),
    table: t('metricExampleTable'),
    chart: t('metricExampleChart'),
  }
  return (
    <>
      <MetricGrid>
        {samples.map(({ kind, title, names, columns, values, wide }) => (
          <MetricTile key={title} wide={wide === true}>
            <Block title={title}>
              <MetricChart
                kind={kind}
                label={title}
                labels={labels}
                categories={names}
                series={columns}
                format={format}
                showValues={values}
                onSelect={(category, index) => {
                  const column = columns.at(index)
                  const value = column?.values.at(category)
                  setPicked(
                    [
                      names.at(category),
                      column?.name,
                      value == null ? labels.missing : format(value),
                    ].join(' · '),
                  )
                }}
              />
            </Block>
          </MetricTile>
        ))}
      </MetricGrid>
      <output>{picked}</output>
    </>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="sheet">
      <Gallery />
    </FormExample>
  )
}

const meta = {
  title: 'UI/MetricChart',
  component: Example,
  args: formArgs,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Example>
export default meta

export const Kinds: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const label = zh ? '柱状图' : 'Bar'
    const card = within(canvas.getByRole('region', { name: label }))
    const toolbar = within(card.getByRole('toolbar', { name: label }))
    const first = toolbar.getByRole('button', { name: /14$/ })
    const next = toolbar.getByRole('button', { name: /6\.75$/ })
    await waitFor(async () => {
      await expect(card.getByRole('img')).not.toBeEmptyDOMElement()
    })
    await userEvent.hover(first)
    await expect(await canvas.findByRole('tooltip')).toHaveTextContent('14')
    await userEvent.unhover(first)
    await userEvent.tab()
    await expect(first).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(next).toHaveFocus()
    await waitFor(async () => {
      await expect(canvas.getByRole('tooltip')).toHaveTextContent('6.75')
    })
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getByRole('status')).toHaveTextContent('6.75')
    await userEvent.click(
      card.getByRole('button', { name: zh ? '查看表格' : 'Show table' }),
    )
    const table = within(card.getByRole('table', { name: label }))
    await expect(table.getByText('6.7500')).toBeVisible()
    await userEvent.click(table.getByText('11'))
    await expect(canvas.getByRole('status')).toHaveTextContent('11')
    await userEvent.click(
      card.getByRole('button', { name: zh ? '查看图表' : 'Show chart' }),
    )
    await expect(card.getByRole('img', { name: label })).toBeVisible()
  },
}

export const Extremes: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings} width="sheet">
      <Gallery extremes />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const groups = within(
      canvas.getByRole('region', {
        name: zh ? '按团队统计工时' : 'Hours by team',
      }),
    )
    await expect(groups.getByText(zh ? '其他' : 'Other')).toBeVisible()
    await userEvent.click(
      groups.getByRole('button', { name: zh ? '查看表格' : 'Show table' }),
    )
    await expect(
      within(groups.getByRole('table')).getAllByRole('columnheader'),
    ).toHaveLength(11)
    await expect(
      canvas.getByText('98765432109876543210.123456789'),
    ).toBeVisible()
    const stages = canvas.getByRole('table', {
      name: zh ? '各阶段的工作项' : 'Items by stage',
    })
    await expect(within(stages).getByText('-3')).toBeVisible()
  },
}

export const Themes: StoryObj<typeof meta> = {
  render: () => (
    <ThemePair>
      <Example theme="light" density="comfortable" locale="en" />
      <Example theme="dark" density="compact" locale="zh-CN" />
    </ThemePair>
  ),
}
