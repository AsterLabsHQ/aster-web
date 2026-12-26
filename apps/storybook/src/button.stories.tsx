import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Button, CountedToggle, Inline, Scope, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

function ButtonExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [action, setAction] = useState('')
  const [following, setFollowing] = useState(false)
  const count = following ? 2 : 1
  const followers = t('itemFollowers', { count })
  const title = t('foundationPanel', {
    section: t('buttons'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-2">
            <Button
              variant="primary"
              icon="Plus"
              onClick={() => {
                setAction(t('buttonPrimary'))
              }}
            >
              {t('buttonPrimary')}
            </Button>
            <Button
              onClick={() => {
                setAction(t('buttonSecondary'))
              }}
            >
              {t('buttonSecondary')}
            </Button>
            <Button variant="outline" icon="Link">
              {t('buttonOutline')}
            </Button>
            <Button variant="ghost" icon="Funnel">
              {t('buttonGhost')}
            </Button>
            <Button variant="destructive">{t('buttonDestructive')}</Button>
          </Inline>
          <Inline className="items-center gap-2">
            <Button size="sm" variant="outline" icon="Search">
              {t('buttonSmall')}
            </Button>
            <Button size="md" variant="outline" icon="Search">
              {t('buttonMedium')}
            </Button>
            <Button size="lg" variant="outline" icon="Search">
              {t('buttonLarge')}
            </Button>
          </Inline>
          <Inline className="items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon="ArrowUpDown"
              trailingIcon="ChevronDown"
            >
              {t('buttonWithIcons')}
            </Button>
            <Button variant="primary" type="submit">
              {t('buttonSubmit')}
            </Button>
            <Button
              variant="secondary"
              disabled
              onClick={() => {
                setAction(t('buttonDisabled'))
              }}
            >
              {t('buttonDisabled')}
            </Button>
          </Inline>
          <Inline className="items-center gap-2">
            <CountedToggle
              icon="Star"
              label={following ? t('itemFollowing') : t('itemFollow')}
              pressed={following}
              disabled={false}
              count={t('badgeCount', { count })}
              countLabel={followers}
              onToggle={() => {
                setFollowing((current) => !current)
              }}
              onCount={() => {
                setAction(followers)
              }}
            />
          </Inline>
          <output>
            {action.length > 0
              ? t('buttonLastAction', { action })
              : t('buttonNoAction')}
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
        <ButtonExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <ButtonExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Button',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [primary, disabled, submit, expected] of [
      ['Create item', 'Unavailable', 'Submit', 'Last action: Create item'],
      ['新建工作项', '不可用', '提交', '最近操作：新建工作项'],
    ] as const) {
      const primaryButton = canvas.getByRole('button', { name: primary })
      await userEvent.click(primaryButton)
      await expect(canvas.getByText(expected)).toBeVisible()

      const disabledButton = canvas.getByRole('button', { name: disabled })
      await expect(disabledButton).toHaveAttribute('data-disabled')
      await userEvent.click(disabledButton)
      await expect(canvas.getByText(expected)).toBeVisible()

      const submitButton = canvas.getByRole('button', { name: submit })
      await expect(submitButton).toHaveAttribute('type', 'submit')
    }
    for (const [follow, following, one, two, action] of [
      [
        'Follow',
        'Following',
        '1 follower',
        '2 followers',
        'Last action: 2 followers',
      ],
      ['关注', '已关注', '1 人关注', '2 人关注', '最近操作：2 人关注'],
    ] as const) {
      const toggle = canvas.getByRole('button', {
        name: follow,
        pressed: false,
      })
      const count = canvas.getByRole('button', { name: one })
      await userEvent.click(toggle)
      await expect(toggle).toHaveAccessibleName(following)
      await expect(toggle).toHaveAttribute('aria-pressed', 'true')
      await expect(count).toHaveAccessibleName(two)
      await userEvent.tab()
      await expect(count).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(canvas.getByText(action)).toBeVisible()
      await expect(toggle).toHaveAccessibleName(following)
      await userEvent.tab({ shift: true })
      await userEvent.keyboard(' ')
      await expect(count).toHaveAccessibleName(one)
      await expect(toggle).toHaveAccessibleName(follow)
    }
  },
}
