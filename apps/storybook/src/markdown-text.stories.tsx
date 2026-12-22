import { useMessages } from '@aster/i18n'
import { ActivityFeed, Scope } from '@aster/ui'
import { ItemBody } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { MarkdownBody } from './markdown-body'
import { StoryLocale } from './story-locale'

function CommentDemo() {
  const t = useMessages()
  return (
    <ItemBody>
      <ActivityFeed
        label={t('tabActivity')}
        entries={[
          {
            kind: 'comment',
            id: 'report',
            actor: { kind: 'agent', name: t('gridAgent') },
            time: {
              text: t('activityMinutesAgo', { count: 5 }),
              full: t('activityFull12'),
            },
            body: <MarkdownBody text={t('markdownReport')} />,
          },
        ]}
        latestText={(count) => t('activityLatest', { count })}
        toText={t('activityTo')}
        emptyText={t('activityEmpty')}
      />
    </ItemBody>
  )
}

function StatesDemo() {
  const t = useMessages()
  return (
    <ItemBody>
      <MarkdownBody text={t('markdownStates')} />
    </ItemBody>
  )
}

function HostileDemo() {
  const t = useMessages()
  return (
    <ItemBody>
      <MarkdownBody text={t('markdownHostile')} />
    </ItemBody>
  )
}

const meta = {
  title: 'UI/Markdown text',
  parameters: { layout: 'fullscreen' },
  args: formArgs,
  decorators: [
    (Story, { args }) => (
      <StoryLocale key={args.locale} locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <Story />
        </Scope>
      </StoryLocale>
    ),
  ],
} satisfies Meta<FormArgs>

export default meta
type Story = StoryObj<typeof meta>

export const Comment: Story = { render: () => <CommentDemo /> }
export const States: Story = { render: () => <StatesDemo /> }
export const Hostile: Story = {
  render: () => <HostileDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText(/onerror/)).toBeVisible()
    await expect(canvas.queryByRole('img')).not.toBeInTheDocument()
    await expect(canvas.getAllByRole('link')).toHaveLength(1)
  },
}
