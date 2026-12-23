import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Inline, Scope, Stack, Tooltip } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'

function TooltipExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const title = t('foundationPanel', {
    section: t('tooltips'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-4">
            <Tooltip content={t('tooltipTopTip')} side="top">
              {t('tooltipTop')}
            </Tooltip>
            <Tooltip content={t('tooltipBottomTip')} side="bottom">
              {t('tooltipBottom')}
            </Tooltip>
            <Tooltip content={t('tooltipLeftTip')} side="left">
              {t('tooltipLeft')}
            </Tooltip>
            <Tooltip content={t('tooltipRightTip')} side="right">
              {t('tooltipRight')}
            </Tooltip>
            <Tooltip content={t('tooltipInstantTip')} side="top" delay={0}>
              {t('tooltipInstant')}
            </Tooltip>
            <Tooltip
              icon="CircleHelp"
              label={t('tooltipHelp')}
              content={t('tooltipTopTip')}
            />
          </Inline>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <TooltipExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <TooltipExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Tooltip',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [name, help] of [
      ['Placement help', 'Appears above the anchor'],
      ['位置帮助', '显示在锚点上方'],
    ] as const) {
      const trigger = canvas.getByRole('button', { name })
      await expect(trigger).toHaveAccessibleDescription(help)
    }
    const enTrigger = canvas.getByRole('button', { name: 'Top placement' })
    await expect(enTrigger).toHaveAccessibleDescription(
      'Appears above the anchor',
    )
    await userEvent.tab()
    await expect(enTrigger).toHaveFocus()
    const enTip = await canvas.findByRole('tooltip')
    await expect(enTip).toHaveTextContent('Appears above the anchor')
    await waitFor(async () => {
      await expect(enTip).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('tooltip')).toBeNull()
    })
    await expect(enTrigger).toHaveFocus()

    for (let i = 0; i < 6; i += 1) await userEvent.tab()
    const zhTrigger = canvas.getByRole('button', { name: '顶部提示' })
    await expect(zhTrigger).toHaveFocus()
    await expect(zhTrigger).toHaveAccessibleDescription('显示在锚点上方')
    const zhTip = await canvas.findByRole('tooltip')
    await expect(zhTip).toHaveTextContent('显示在锚点上方')
    await waitFor(async () => {
      await expect(zhTip).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('tooltip')).toBeNull()
    })
    await expect(zhTrigger).toHaveFocus()
    await userEvent.hover(enTrigger)
    await expect(await canvas.findByRole('tooltip')).toHaveTextContent(
      'Appears above the anchor',
    )
    await userEvent.unhover(enTrigger)
    await waitFor(async () => {
      await expect(canvas.queryByRole('tooltip')).toBeNull()
    })
  },
}
