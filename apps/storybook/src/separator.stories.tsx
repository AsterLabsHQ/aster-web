import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Inline, Scope, Separator, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

function SeparatorExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const title = t('foundationPanel', {
    section: t('separators'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Stack className="gap-2">
            <p>{t('separatorSectionTop')}</p>
            <Separator />
            <p>{t('separatorSectionBottom')}</p>
          </Stack>
          <Separator label={t('separatorLabel')} />
          <Inline className="items-center gap-3">
            <span>{t('separatorLeft')}</span>
            <Separator orientation="vertical" />
            <span>{t('separatorRight')}</span>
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
        <SeparatorExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <SeparatorExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Separator',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    // Only the labelled separators participate in the accessibility tree.
    await expect(canvas.getAllByRole('separator')).toHaveLength(2)
    for (const label of ['Section divider', '区块分割线']) {
      const divider = canvas.getByRole('separator', { name: label })
      await expect(divider).toHaveAttribute('aria-orientation', 'horizontal')
    }
  },
}
