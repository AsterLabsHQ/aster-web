import { hueLabel, StoryLocale, useCountFormat } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { CountBadge, Inline, Scope, Stack, StatusDot } from '@aster/ui'
import { Panel, ThemePair, optionHues } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

function BadgeExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const format = useCountFormat()
  const title = t('foundationPanel', {
    section: t('badges'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Stack className="gap-2">
            <p>{t('badgeNeutral')}</p>
            <Inline className="items-center gap-2">
              <CountBadge count={0} format={format} />
              <CountBadge count={1} format={format} />
              <CountBadge count={99} format={format} />
              <CountBadge count={100} format={format} />
              <CountBadge count={12} max={9} format={format} />
            </Inline>
          </Stack>
          <Stack className="gap-2">
            <p>{t('badgeDestructive')}</p>
            <Inline className="items-center gap-2">
              <CountBadge count={0} format={format} tone="destructive" />
              <CountBadge count={1} format={format} tone="destructive" />
              <CountBadge count={99} format={format} tone="destructive" />
              <CountBadge count={100} format={format} tone="destructive" />
              <CountBadge
                count={12}
                max={9}
                format={format}
                tone="destructive"
              />
            </Inline>
          </Stack>
          {/* CountBadge is aria-hidden; the parent announces the count in its accessible name. */}
          <Inline className="items-center gap-4">
            <section
              aria-label={t('badgeInboxCount', { count: 12 })}
              className="flex items-center gap-1.5"
            >
              <span>{t('inbox')}</span>
              <CountBadge count={12} format={format} tone="destructive" />
            </section>
            <section
              aria-label={t('badgeTasksCount', { count: 100 })}
              className="flex items-center gap-1.5"
            >
              <span>{t('tabTable')}</span>
              <CountBadge count={100} format={format} tone="neutral" />
            </section>
          </Inline>
          <Stack className="gap-2">
            <p>{t('badgeStatus')}</p>
            <Inline className="items-center gap-3">
              {optionHues.map((hue) => (
                <Inline key={hue} className="items-center gap-1.5">
                  <StatusDot hue={hue} />
                  <span>{t(hueLabel(hue))}</span>
                </Inline>
              ))}
            </Inline>
          </Stack>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <BadgeExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <BadgeExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Badge',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(canvas.queryByText('0')).toBeNull()
    await expect(canvas.getAllByText('99')).toHaveLength(4)
    await expect(canvas.getAllByText('9+')).toHaveLength(4)
    for (const name of ['Open items, 100 total', '待办工作项，共 100 项']) {
      await expect(canvas.getByRole('region', { name })).toHaveTextContent(
        '99+',
      )
    }
  },
}
