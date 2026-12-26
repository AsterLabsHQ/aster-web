import { useMessages } from '@aster/i18n/stories'
import {
  ActivityFeed,
  Button,
  CommentThread,
  IconButton,
  Inline,
  ItemBody,
  ReactionList,
  ReactionPicker,
  ReplyList,
  Scope,
  type ActivityComment,
  type CommentReaction,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { MarkdownBody } from './markdown-body'
import { StoryLocale } from './story-locale'

function useReactions() {
  const t = useMessages()
  const [mine, setMine] = useState<ReadonlySet<string>>(new Set(['heart']))
  function of(id: string, others: number) {
    const value = others + (mine.has(id) ? 1 : 0)
    return {
      id,
      count: t('metricNumber', { value }),
      pressed: mine.has(id),
      people: t('gridPersonA'),
      value,
    }
  }
  const all: readonly (CommentReaction & { readonly value: number })[] = [
    { ...of('thumbs', 2), icon: 'ThumbsUp', label: t('reactionThumbsUp') },
    { ...of('down', 0), icon: 'ThumbsDown', label: t('reactionThumbsDown') },
    { ...of('heart', 0), icon: 'Heart', label: t('reactionHeart') },
    { ...of('laugh', 0), icon: 'Laugh', label: t('reactionLaugh') },
    { ...of('party', 11), icon: 'PartyPopper', label: t('reactionCelebrate') },
    { ...of('confused', 0), icon: 'Meh', label: t('reactionConfused') },
    { ...of('eyes', 0), icon: 'Eye', label: t('reactionEyes') },
    { ...of('rocket', 0), icon: 'Rocket', label: t('reactionRocket') },
  ]
  function react(id: string, on: boolean) {
    const next = new Set(mine)
    if (on) next.add(id)
    else next.delete(id)
    setMine(next)
  }
  return { all, chosen: all.filter(({ value }) => value > 0), react }
}

// Every state of a comment that people answer.
function ThreadsDemo() {
  const t = useMessages()
  const { all, chosen, react } = useReactions()
  const [open, setOpen] = useState(true)
  const [closed, setClosed] = useState(false)
  const time = {
    text: t('activityMinutesAgo', { count: 5 }),
    full: t('activityFull12'),
  }
  const maya = {
    kind: 'member',
    memberId: 'maya',
    name: t('gridPersonA'),
  } as const
  const leo = {
    kind: 'member',
    memberId: 'leo',
    name: t('gridPersonB'),
  } as const
  const agent = { kind: 'agent', name: t('gridAgent') } as const
  const tools = (
    <>
      <ReactionPicker label={t('reactionAdd')} choices={all} onReact={react} />
      <IconButton icon="Reply" label={t('commentReply')} />
    </>
  )
  const replies: ActivityComment[] = [
    {
      kind: 'comment',
      id: 'one',
      actor: agent,
      time,
      body: <MarkdownBody text={t('activityReply1')} />,
      reactions: (
        <ReactionList label={t('reactions')} reactions={all.slice(0, 1)} />
      ),
    },
    {
      kind: 'comment',
      id: 'two',
      actor: leo,
      time,
      edited: t('activityEdited'),
      body: <MarkdownBody text={t('activityReply3')} />,
    },
    {
      kind: 'comment',
      id: 'three',
      actor: leo,
      time,
      body: <MarkdownBody text={t('activityRefusedComment')} />,
      delivery: {
        state: 'failed',
        text: t('recordFailed'),
        actions: [{ label: t('drawerRetry'), onSelect: () => undefined }],
      },
    },
  ]
  const entries: readonly ActivityComment[] = [
    {
      kind: 'comment',
      id: 'open',
      actor: maya,
      time,
      menu: tools,
      body: <MarkdownBody text={t('activityReply2')} />,
      reactions: (
        <ReactionList
          label={t('reactions')}
          reactions={chosen}
          onReact={react}
        />
      ),
      thread: (
        <CommentThread
          label={t('commentReplyCount', { count: 3 })}
          open={open}
          onOpenChange={setOpen}
        >
          <ReplyList
            label={t('commentReplies')}
            replies={open ? replies : replies.slice(-1)}
            more={
              open
                ? { label: t('commentMore'), onSelect: () => undefined }
                : undefined
            }
          />
          <Inline>
            <Button variant="ghost" size="sm" icon="Reply">
              {t('commentReply')}
            </Button>
          </Inline>
        </CommentThread>
      ),
    },
    {
      kind: 'comment',
      id: 'closed',
      actor: leo,
      time,
      menu: tools,
      body: <MarkdownBody text={t('activityOwnComment')} />,
      thread: (
        <CommentThread
          label={t('commentReplyCount', { count: 5 })}
          open={closed}
          onOpenChange={setClosed}
        >
          <ReplyList
            label={t('commentReplies')}
            replies={[
              {
                kind: 'comment',
                id: 'newest',
                actor: maya,
                time,
                body: <MarkdownBody text={t('activityReply1')} />,
              },
            ]}
            note={closed ? t('placesLoading') : undefined}
          />
        </CommentThread>
      ),
    },
    {
      kind: 'comment',
      id: 'deleted',
      actor: { kind: 'nobody', name: t('commentDeleted') },
      time,
      body: null,
      thread: (
        <CommentThread open={false} onOpenChange={() => undefined}>
          <ReplyList
            label={t('commentReplies')}
            replies={[
              {
                kind: 'comment',
                id: 'left',
                actor: leo,
                time,
                body: <MarkdownBody text={t('activityReply3')} />,
              },
            ]}
          />
        </CommentThread>
      ),
    },
  ]
  return (
    <ItemBody>
      <ActivityFeed
        label={t('tabComments')}
        entries={entries}
        latestText={(count) => t('activityLatest', { count })}
        toText={t('activityTo')}
        emptyText={t('activityEmpty')}
      />
    </ItemBody>
  )
}

const meta = {
  title: 'UI/Comment thread',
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
type Story = StoryObj<FormArgs>

export const States: Story = {
  render: () => <ThreadsDemo />,
  play: async ({ canvas, userEvent }) => {
    const [first] = canvas.getAllByRole('article', { name: /Maya|周明远/ })
    if (!first) throw new Error('MISSING_COMMENT')
    const comment = within(first)
    const replies = comment.getByRole('list', { name: /Replies|回复列表/ })
    await expect(within(replies).getAllByRole('article')).toHaveLength(3)
    // A second press takes the reaction back, and nobody else chose it.
    const [bar] = comment.getAllByRole('toolbar', {
      name: /Reactions|表情回应/,
    })
    if (!bar) throw new Error('MISSING_REACTIONS')
    const heart = within(bar).getByRole('button', { name: /Heart|爱心/ })
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(heart)
    await expect(heart).not.toBeInTheDocument()
    // A closed thread still shows the newest reply, and the focus stays on its button.
    const toggle = comment.getByRole('button', { name: /3 replies|3 条回复/ })
    await userEvent.click(toggle)
    await expect(within(replies).getAllByRole('article')).toHaveLength(1)
    await expect(toggle).toHaveFocus()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  },
}
