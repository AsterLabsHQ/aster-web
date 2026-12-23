import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Inline, Scope, Skeleton, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'

function SkeletonExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const title = t('foundationPanel', {
    section: t('skeletons'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <section
          aria-label={t('skeletonText')}
          aria-busy="true"
          className="flex flex-col gap-4"
        >
          <Stack className="gap-2">
            <p>{t('skeletonText')}</p>
            <Skeleton shape="text" size="xs" />
            <Skeleton shape="text" size="sm" />
            <Skeleton shape="text" size="md" />
            <Skeleton shape="text" size="lg" />
            <Skeleton shape="text" size="xl" />
          </Stack>
          <Stack className="gap-2">
            <p>{t('skeletonCircle')}</p>
            <Inline className="items-center gap-2">
              <Skeleton shape="circle" size="xs" />
              <Skeleton shape="circle" size="sm" />
              <Skeleton shape="circle" size="md" />
              <Skeleton shape="circle" size="lg" />
              <Skeleton shape="circle" size="xl" />
            </Inline>
          </Stack>
          <Stack className="gap-2">
            <p>{t('skeletonBlock')}</p>
            <Skeleton shape="block" size="xs" />
            <Skeleton shape="block" size="sm" />
            <Skeleton shape="block" size="md" />
            <Skeleton shape="block" size="lg" />
            <Skeleton shape="block" size="xl" />
          </Stack>
        </section>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <SkeletonExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <SkeletonExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Skeleton',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    for (const label of ['Text lines', '文本占位']) {
      const busy = canvas.getByRole('region', { name: label })
      await expect(busy).toHaveAttribute('aria-busy', 'true')
      const shapes = within(busy).getAllByText('', {
        selector: '[aria-hidden=true]',
      })
      await expect(shapes).toHaveLength(15)
      await expect(shapes[0]).toHaveStyle({ height: '16px' })
      await expect(shapes[7]).toHaveStyle({ height: '24px', width: '24px' })
      await expect(shapes[14]).toHaveStyle({ height: '44px' })
    }
  },
}
