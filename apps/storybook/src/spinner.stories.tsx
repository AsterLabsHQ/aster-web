import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Inline, Scope, Spinner, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'

function SpinnerExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const title = t('foundationPanel', {
    section: t('spinners'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-4">
            <Spinner size="sm" label={t('spinnerSmall')} />
            <Spinner size="md" label={t('spinnerMedium')} />
          </Inline>
          <Inline className="items-center gap-2">
            <Spinner size="sm" label={t('spinnerInlineText')} />
            <span>{t('spinnerInlineText')}</span>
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
        <SpinnerExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <SpinnerExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Spinner',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    for (const label of [
      'Loading small preview',
      'Loading workspace data',
      '正在加载紧凑预览',
      '正在加载工作区数据',
    ]) {
      const status = canvas.getByRole('status', { name: label })
      await expect(status).toBeVisible()
      await expect(within(status).getByText(label)).toHaveClass('sr-only')
      const arc = within(status).getByText('', {
        selector: '[aria-hidden=true]',
      })
      await expect(arc).toHaveClass(
        'animate-spin',
        'motion-reduce:animate-none',
      )
      await expect(arc).toBeVisible()
    }
  },
}
