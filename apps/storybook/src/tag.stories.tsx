import { useState } from 'react'
import { hueLabel, StoryLocale, type Hue } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Box, Inline, Page, Scope, Stack, Tag } from '@aster/ui'
import { Panel, ThemePair, optionHues } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'

function TagExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [removable, setRemovable] = useState<readonly Hue[]>(['blue', 'purple'])
  const [long, setLong] = useState(true)
  const title = t('foundationPanel', {
    section: t('tags'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Stack className="gap-2">
            <p>{t('tagSubtle')}</p>
            <Inline className="gap-2">
              {optionHues.map((hue) => (
                <Tag key={hue} hue={hue}>
                  {t(hueLabel(hue))}
                </Tag>
              ))}
            </Inline>
          </Stack>
          <Stack className="gap-2">
            <p>{t('tagSolid')}</p>
            <Inline className="gap-2">
              {optionHues.map((hue) => (
                <Tag key={hue} hue={hue} variant="solid">
                  {t(hueLabel(hue))}
                </Tag>
              ))}
            </Inline>
          </Stack>
          <ThemePair>
            <Box className="min-w-0">
              {long && (
                <Tag
                  hue="purple"
                  variant="solid"
                  truncated
                  remove={{
                    label: t('tagRemove', { label: t('tagLong') }),
                    onRemove: () => {
                      setLong(false)
                    },
                  }}
                >
                  {t('tagLong')}
                </Tag>
              )}
            </Box>
          </ThemePair>
          <Inline className="gap-2">
            {removable.map((hue) => {
              const label = t(hueLabel(hue))
              return (
                <Tag
                  key={hue}
                  hue={hue}
                  variant={hue === 'purple' ? 'solid' : 'subtle'}
                  remove={{
                    label: t('tagRemove', { label }),
                    onRemove: () => {
                      setRemovable((current) =>
                        current.filter((item) => item !== hue),
                      )
                    },
                  }}
                >
                  {label}
                </Tag>
              )
            })}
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
        <TagExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <TagExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Tag',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

function CardTag() {
  const t = useMessages()
  const [shown, setShown] = useState(true)
  return (
    <Scope density="comfortable" theme="light">
      <Page>
        {shown && (
          <Tag
            hue="purple"
            variant="solid"
            truncated
            remove={{
              label: t('tagRemove', { label: t('tagLong') }),
              onRemove: () => {
                setShown(false)
              },
            }}
          >
            {t('tagLong')}
          </Tag>
        )}
      </Page>
    </Scope>
  )
}

export const OnCard: StoryObj<typeof meta> = {
  render: () => (
    <StoryLocale locale="en">
      <CardTag />
    </StoryLocale>
  ),
}

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    // Non-truncated tags create no tooltip trigger tab stop.
    await expect(
      canvas.queryByRole('button', { name: 'In progress' }),
    ).toBeNull()
    await expect(canvas.queryByRole('button', { name: '进行中' })).toBeNull()

    for (const label of [
      'Remove In progress',
      '移除 进行中',
      'Remove In review',
      '移除 评审中',
    ]) {
      const button = canvas.getByRole('button', { name: label })
      await userEvent.click(button)
      await expect(canvas.queryByRole('button', { name: label })).toBeNull()
    }

    // Only the truncated tags remain focusable and reveal their full label on focus.
    for (const fullLabel of [
      'Release readiness checklist for milestone Q4',
      '第四季度里程碑上线准备检查清单',
    ]) {
      const trigger = canvas.getByRole('button', { name: fullLabel })
      await expect(trigger).not.toHaveAttribute('aria-describedby')
      await userEvent.hover(trigger)
      const hovered = await canvas.findByRole('tooltip')
      await waitFor(async () => {
        await expect(hovered).toBeVisible()
      })
      await expect(hovered).toHaveTextContent(fullLabel)
      await userEvent.unhover(trigger)
      await waitFor(async () => {
        await expect(hovered).not.toBeInTheDocument()
      })
      await userEvent.tab()
      await expect(trigger).toHaveFocus()
      const tip = await canvas.findByRole('tooltip')
      await waitFor(async () => {
        await expect(tip).toBeVisible()
      })
      await expect(tip).toHaveTextContent(fullLabel)
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(canvas.queryByRole('tooltip')).toBeNull()
      })
      await userEvent.tab()
      const remove = canvas.getByRole('button', {
        name:
          (fullLabel.startsWith('Release') ? 'Remove ' : '移除 ') + fullLabel,
      })
      await expect(remove).toHaveFocus()
      await userEvent.keyboard(' ')
      await expect(trigger).not.toBeInTheDocument()
    }
  },
}
