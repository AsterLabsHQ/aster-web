import { Fragment, useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import {
  Box,
  Button,
  Dialog,
  Grid,
  Inline,
  Input,
  Scope,
  Stack,
  TypeIcon,
} from '@aster/ui'
import {
  ThemePair,
  Panel,
  ColorSamples,
  swatchValues,
  OptionSamples,
  AvatarSamples,
  TypeSamples,
  TextSamples,
  SurfaceSamples,
  IconSamples,
} from '@aster/ui/foundations'
import * as Glyphs from '@aster/ui/icons'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'

function Controls() {
  const t = useMessages()
  const [name, setName] = useState('')
  return (
    <Grid className="gap-4">
      <Box>
        <Input
          label={t('label')}
          value={name}
          error={name ? '' : t('invalid')}
          onChange={setName}
        />
      </Box>
      <Inline className="gap-2">
        <Button variant="primary" disabled>
          {t('title')}
        </Button>
        <Dialog
          trigger={t('about')}
          title={t('about')}
          description={t('description')}
          close={t('close')}
        />
      </Inline>
    </Grid>
  )
}
function Specimen() {
  return (
    <Stack className="gap-6">
      <StoryLocale locale="en">
        <Scope density="comfortable" theme="light">
          <Controls />
        </Scope>
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <Scope density="compact" theme="dark">
          <Controls />
        </Scope>
      </StoryLocale>
    </Stack>
  )
}
const meta = {
  title: 'UI/Foundation',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta
export const Overlay: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [label, open, title, error, height] of [
      [
        'Workspace name',
        'About Aster',
        'Workspace',
        'Enter a workspace name.',
        '2.5rem',
      ],
      ['工作区名称', '关于 Aster', '工作区', '请输入工作区名称。', '2rem'],
    ] as const) {
      const input = canvas.getByRole('textbox', { name: label })
      const trigger = canvas.getByRole('button', { name: open })
      const disabled = canvas.getByRole('button', { name: title })
      await expect(disabled).toHaveAttribute('data-disabled')
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(input).toHaveAccessibleDescription(error)
      await expect(getComputedStyle(input).getPropertyValue('height')).toBe(
        '36px',
      )
      await expect(getComputedStyle(trigger).getPropertyValue('height')).toBe(
        '32px',
      )
      await userEvent.type(input, 'A')
      await expect(input).toHaveValue('A')
      await expect(input).toHaveAttribute('aria-invalid', 'false')
      await expect(input).not.toHaveAttribute('aria-describedby')
      await expect(canvas.queryByText(error)).toBeNull()
      await userEvent.click(trigger)
      const dialog = await canvas.findByRole('dialog', { name: open })
      await expect(dialog.closest('[data-overlay-host]')).not.toBeNull()
      await expect(dialog.closest('[data-theme]')).toBe(
        trigger.closest('[data-theme]'),
      )
      await expect(
        getComputedStyle(dialog).getPropertyValue('--row-h').trim(),
      ).toBe(height)
      await waitFor(async () => {
        await expect(dialog).toHaveStyle({ opacity: '1' })
      })
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(dialog).not.toBeInTheDocument()
        await expect(trigger).toHaveFocus()
      })
    }
  },
}

type Section =
  | 'colors'
  | 'options'
  | 'avatars'
  | 'workItems'
  | 'typography'
  | 'surfaces'
  | 'icons'
function Examples({
  section,
  theme,
  density,
}: {
  section: Section
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const title = t('foundationPanel', {
    section: t(section),
    theme: t(theme),
    density: t(density),
  })
  const roleLabel = (role: string) => t('foundationRole', { role })
  const utilityLabel = (utility: string) => t('foundationUtility', { utility })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        {section === 'colors' && (
          <ColorSamples
            theme={theme}
            roleLabel={roleLabel}
            valueLabel={(value, source) =>
              t('foundationValue', { value, source })
            }
          />
        )}
        {section === 'options' && (
          <OptionSamples
            label={(hue, subtle) =>
              roleLabel('option-' + hue + (subtle ? '-subtle' : ''))
            }
          />
        )}
        {section === 'avatars' && (
          <AvatarSamples
            initial={t('initial')}
            agent={t('agent')}
            tintLabel={(tint) => roleLabel('avatar-' + String(tint))}
          />
        )}
        {section === 'workItems' && (
          <TypeSamples>
            {(type) => (
              <>
                <TypeIcon type={type} size="sm" aria-label={t(type)} />
                <TypeIcon type={type} aria-label={t(type)} />
                <TypeIcon type={type} size="lg" aria-label={t(type)} />
                {t(type)}
              </>
            )}
          </TypeSamples>
        )}
        {section === 'typography' && (
          <TextSamples
            stepLabel={(step) => utilityLabel('text-' + step)}
            sample={t('sample')}
            digits={t('digits')}
          />
        )}
        {section === 'surfaces' && (
          <SurfaceSamples utilityLabel={utilityLabel} />
        )}
        {section === 'icons' && (
          <IconSamples
            reference={Object.entries(Glyphs).map(([name, Icon]) => (
              <Fragment key={name}>
                <span data-testid={name}>
                  <Icon />
                </span>
              </Fragment>
            ))}
            glyphLabel={(glyph) => t('foundationGlyph', { glyph })}
          >
            <Glyphs.Inbox size="xs" aria-label={t('inbox')} />
            <Glyphs.Inbox size="sm" aria-label={t('inbox')} />
            <Glyphs.Inbox aria-label={t('inbox')} />
            <Glyphs.Inbox size="lg" aria-label={t('inbox')} />
          </IconSamples>
        )}
      </Panel>
    </Scope>
  )
}

function examples(section: Section) {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <Examples section={section} theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <Examples section={section} theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

export const Colors: StoryObj<typeof meta> = {
  render: () => examples('colors'),
  play: async ({ canvas }) => {
    const panels = canvas.getAllByRole('heading')
    await expect(panels).toHaveLength(2)
    for (const [heading, theme, locale] of [
      [panels.at(0), 'light', 'en'],
      [panels.at(1), 'dark', 'zh-CN'],
    ] as const) {
      const section = heading?.closest('section')
      if (!section) throw new Error('Missing color gallery')
      await expect(section.closest('[lang]')).toHaveAttribute('lang', locale)
      const panel = within(section)
      const roles = swatchValues(theme)
      await expect(panel.getAllByTestId('swatch')).toHaveLength(roles.length)
      for (const { role, value } of roles) {
        const row = panel.getByText(role).closest('div')
        if (!row) throw new Error(role)
        await expect(within(row).getByTestId('swatch')).toHaveStyle({
          backgroundColor: value,
        })
      }
    }
  },
}
export const Options: StoryObj<typeof meta> = {
  render: () => examples('options'),
}
export const Avatars: StoryObj<typeof meta> = {
  render: () => examples('avatars'),
}
export const Typography: StoryObj<typeof meta> = {
  render: () => examples('typography'),
}
export const Surfaces: StoryObj<typeof meta> = {
  render: () => examples('surfaces'),
}
export const WorkItems: StoryObj<typeof meta> = {
  render: () => examples('workItems'),
  play: async ({ canvas }) => {
    for (const name of ['Defect', '缺陷']) {
      const tiles = canvas.getAllByRole('img', { name })
      await expect(tiles).toHaveLength(3)
      const dimensions = tiles.map((tile) => {
        const css = getComputedStyle(tile)
        return [
          css.getPropertyValue('width'),
          css.getPropertyValue('height'),
          css.getPropertyValue('border-radius'),
        ]
      })
      await expect(dimensions).toEqual([
        ['18px', '18px', '5px'],
        ['22px', '22px', '6px'],
        ['24px', '24px', '6px'],
      ])
      for (const tile of tiles)
        await expect(tile).toHaveClass('bg-type-defect', 'text-type-foreground')
    }
  },
}
export const Icons: StoryObj<typeof meta> = {
  render: () => examples('icons'),
  play: async ({ canvas }) => {
    const svg = { selector: 'svg' }
    const [reference] = canvas.getAllByTestId('glyph-reference')
    if (!reference) throw new Error('Missing glyph reference')
    for (const name of [
      'User',
      'Hash',
      'GripVertical',
      'FoldHorizontal',
      'TriangleAlert',
    ]) {
      await expect(canvas.getAllByText(name)).toHaveLength(2)
    }
    for (const name of Object.keys(Glyphs)) {
      const expected = within(within(reference).getByTestId(name)).getByText(
        '',
        svg,
      )
      const labels = canvas.getAllByText(name)
      await expect(labels).toHaveLength(2)
      for (const label of labels) {
        const tile = label.closest('div')
        if (!tile) throw new Error(name)
        await expect(within(tile).getByText('', svg)).toEqual(expected)
      }
    }
    // Only the labelled samples participate in the accessibility tree.
    await expect(canvas.getAllByRole('img')).toHaveLength(8)
    for (const name of ['Inbox', '收件箱']) {
      const samples = canvas.getAllByRole('img', { name })
      await expect(
        samples.map((sample) =>
          getComputedStyle(sample).getPropertyValue('width'),
        ),
      ).toEqual(['12px', '14px', '16px', '18px'])
      for (const sample of samples) {
        await expect(sample).toHaveAttribute('stroke', 'currentColor')
        await expect(sample).toHaveAttribute('stroke-width', '2')
        await expect(sample).not.toHaveAttribute('aria-hidden')
      }
    }
  },
}
