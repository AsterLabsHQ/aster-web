import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import {
  AgentAvatar,
  Avatar,
  AvatarGroup,
  Button,
  Inline,
  Scope,
  Stack,
  type AvatarSize,
} from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within, waitFor } from 'storybook/test'

const sizes: readonly AvatarSize[] = ['xs', 'sm', 'md', 'lg']

function AvatarExamples({
  theme,
  density,
  locale,
}: {
  theme: 'light' | 'dark'
  locale: 'en' | 'zh-CN'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const title = t('foundationPanel', {
    section: t('avatars'),
    theme: t(theme),
    density: t(density),
  })
  const people = [
    { memberId: 'member-1', name: t('avatarAlice') },
    { memberId: 'member-2', name: t('avatarBob') },
    { memberId: 'agent-1', name: t('avatarAgent'), agent: true },
    { memberId: 'member-3', name: t('avatarMaya') },
    { memberId: 'member-4', name: t('avatarNoah') },
    { memberId: 'member-5', name: t('avatarSam') },
  ]
  const names = new Intl.ListFormat(locale).format(
    people.slice(0, 3).map((person) => person.name),
  )
  const [showImage, setShowImage] = useState(true)
  const picture =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
  const crowd = [
    ...people,
    ...Array.from({ length: 120 }, (_, i) => ({
      memberId: String(i),
      name: t('avatarMaya'),
    })),
  ]
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-3">
            {sizes.map((size) => (
              <Avatar
                key={size}
                memberId="member-1"
                name={t('avatarAlice')}
                size={size}
              />
            ))}
          </Inline>
          <Inline className="items-center gap-3">
            {people
              .filter((person) => person.agent !== true)
              .map((person) => (
                <Inline key={person.memberId} className="items-center gap-1.5">
                  <Avatar
                    memberId={person.memberId}
                    name={person.name}
                    size="md"
                    decorative
                  />
                  <span>{person.name}</span>
                </Inline>
              ))}
          </Inline>
          <Inline className="items-center gap-3">
            {sizes.map((size) => (
              <AgentAvatar key={size} name={t('avatarAgent')} size={size} />
            ))}
          </Inline>
          <Stack className="gap-2">
            {sizes.map((size) => (
              <AvatarGroup
                key={size}
                people={people}
                max={3}
                size={size}
                label={t('avatarParticipants', { names })}
                overflowText={(count) => t('avatarOverflowText', { count })}
                overflowLabel={(count) => t('avatarOverflow', { count })}
              />
            ))}
            <AvatarGroup
              people={crowd}
              size="xs"
              label={t('avatarParticipants', { names })}
              overflowText={(count) => t('avatarOverflowText', { count })}
              overflowLabel={(count) => t('avatarOverflow', { count })}
            />
            <AvatarGroup
              people={people.slice(0, 4)}
              size="xs"
              label={t('avatarParticipants', { names })}
              overflowText={(count) => t('avatarOverflowText', { count })}
              overflowLabel={(count) => t('avatarOverflow', { count })}
            />
          </Stack>
          <Inline className="items-center gap-2">
            <Avatar
              memberId="member-2"
              name={t('avatarBob')}
              src={showImage ? picture : undefined}
            />
            <Avatar
              memberId="member-3"
              name={t('avatarMaya')}
              src="/broken-avatar.png"
            />
            <Button
              onClick={() => {
                setShowImage(false)
              }}
            >
              {t('avatarRemove')}
            </Button>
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
        <AvatarExamples locale="en" theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <AvatarExamples locale="zh-CN" theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Avatar',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [name, initial, overflow] of [
      ['Alice Chen', 'A', '3 more members'],
      ['陈知行', '陈', '另外 3 位成员'],
    ] as const) {
      const avatars = canvas.getAllByRole('img', { name })
      await expect(avatars).toHaveLength(sizes.length)
      for (const avatar of avatars) {
        await expect(within(avatar).getByText(initial)).toHaveAttribute(
          'translate',
          'no',
        )
      }
      await expect(canvas.getAllByText(overflow)).toHaveLength(sizes.length)
    }
    for (const [phrase, picture, fallback, remove, more, one] of [
      [
        'Participants: Alice Chen, Bob Lin, and Triage agent',
        'Bob Lin',
        'B',
        'Remove picture',
        '123 more members',
        '1 more member',
      ],
      [
        '参与人：陈知行、林清浅和分流智能体',
        '林清浅',
        '林',
        '移除头像',
        '另外 123 位成员',
        '另外 1 位成员',
      ],
    ] as const) {
      const groups = canvas.getAllByText(phrase)
      await expect(groups).toHaveLength(sizes.length + 2)
      for (const announcement of groups) {
        await expect(announcement).toHaveClass('sr-only')
      }
      const loaded = canvas.getByRole('img', { name: picture })
      await expect(
        await within(loaded).findByText('', { selector: 'img' }),
      ).toBeVisible()
      // The visual test observes the failed request before checking its initial.
      await userEvent.click(canvas.getByRole('button', { name: remove }))
      await waitFor(async () => {
        const cleared = within(canvas.getByRole('img', { name: picture }))
        await expect(cleared.getByText(fallback)).toBeVisible()
        await expect(cleared.queryByText('', { selector: 'img' })).toBeNull()
      })
      await expect(canvas.getByText(one)).toHaveClass('sr-only')
      await expect(canvas.getByText(more)).toHaveClass('sr-only')
    }
    await expect(
      canvas.getAllByText('', { selector: '[aria-hidden="true"] > svg' }),
    ).toHaveLength(2 * (sizes.length + 2))
    await expect(canvas.getAllByText('+1')).toHaveLength(2)
    await expect(canvas.getAllByText('+123')).toHaveLength(2)
    const chips = canvas.getAllByText('+3')
    await expect(chips).toHaveLength(sizes.length * 2)
    for (const chip of chips) {
      await expect(chip).toBeVisible()
      await expect(chip).toHaveAttribute('aria-hidden', 'true')
      await expect(chip).not.toHaveAttribute('translate')
    }
  },
}
