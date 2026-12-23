import { useMessages } from '@aster/i18n'
import { Scope } from '@aster/ui'
import { ItemBody } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { CommentFeed, CommentForm, type StoryComment } from './comments'
import { formArgs, type FormArgs } from './form-examples'
import { MarkdownBody } from './markdown-body'
import { StoryLocale } from './story-locale'

// Shows what was sent below, as the feed would.
function FormDemo({ text: initial }: { text: string }) {
  const [text, setText] = useState(initial)
  const [sent, setSent] = useState('')
  return (
    <ItemBody>
      <CommentForm
        text={text}
        onTextChange={setText}
        onSend={(message) => {
          setSent(message.text)
        }}
      />
      {sent !== '' && <MarkdownBody text={sent} />}
    </ItemBody>
  )
}

function WrittenDemo() {
  const t = useMessages()
  return <FormDemo text={t('composerDraft')} />
}

function SelectedDemo() {
  const t = useMessages()
  return <FormDemo text={t('composerSelected')} />
}

function LimitDemo() {
  const t = useMessages()
  const line = t('composerLong')
  // Every sign of the Chinese line takes three bytes.
  const size = line.length * (/^[ -~]*$/.test(line) ? 1 : 3)
  return <FormDemo text={line.repeat(Math.floor(15_900 / size))} />
}

function FeedDemo() {
  const t = useMessages()
  const [draft, setDraft] = useState('')
  const [comments, setComments] = useState<readonly StoryComment[]>(() => [
    { id: 'first', text: t('composerCorrected'), edited: false },
  ])
  return (
    <ItemBody>
      <CommentFeed
        before={[]}
        comments={comments}
        onChange={(id, text) => {
          setComments((all) =>
            all.map((one) =>
              one.id === id ? { id, text, edited: true } : one,
            ),
          )
        }}
      />
      <CommentForm
        text={draft}
        onTextChange={setDraft}
        onSend={({ text }) => {
          setComments((all) => [
            ...all,
            { id: String(all.length), text, edited: false },
          ])
        }}
      />
    </ItemBody>
  )
}

const meta = {
  title: 'UI/Comment composer',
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

export const Rest: Story = { render: () => <FormDemo text="" /> }
export const Written: Story = { render: () => <WrittenDemo /> }
export const Selected: Story = { render: () => <SelectedDemo /> }
export const Limit: Story = { render: () => <LimitDemo /> }
export const Feed: Story = { render: () => <FeedDemo /> }
