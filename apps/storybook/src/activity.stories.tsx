import { useMessages } from '@aster/i18n/stories'
import {
  ActivityFeed,
  boardHold,
  Breadcrumb,
  Button,
  DetailDrawer,
  DrawerBody,
  IconButton,
  Inline,
  Menu,
  MenuItem,
  Scope,
  Tab,
  TabList,
  Tabs,
  Textarea,
  type ActivityActor,
  type ActivityChange,
  type ActivityComment,
  type ActivityEntry,
  type ActivityGroup,
  type DetailDrawerProps,
  DrawerFooterBar,
  ItemBody,
  ViewFrame,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useEffectEvent, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { MarkdownBody } from './markdown-body'
import { StoryLocale } from './story-locale'

type Filter = 'all' | 'comments' | 'changes'
type PendingAction =
  | { readonly kind: 'earlier' }
  | { readonly kind: 'send'; readonly id: string }
  | { readonly kind: 'refuse'; readonly id: string }
  | { readonly kind: 'retry'; readonly id: string }
  | { readonly kind: 'delete'; readonly id: string }

function useActors() {
  const t = useMessages()
  const maya: ActivityActor = {
    kind: 'member',
    memberId: 'maya',
    name: t('gridPersonA'),
  }
  const leo: ActivityActor = {
    kind: 'member',
    memberId: 'leo',
    name: t('gridPersonB'),
  }
  const amelia: ActivityActor = {
    kind: 'member',
    memberId: 'amelia',
    name: t('gridPersonC'),
  }
  const agent: ActivityActor = {
    kind: 'agent',
    name: t('gridAgent'),
  }
  const automation: ActivityActor = {
    kind: 'automation',
    name: t('activityAutomation'),
  }
  return { maya, leo, amelia, agent, automation }
}

function FeedDemo() {
  const t = useMessages()
  const { maya, leo, amelia, agent, automation } = useActors()
  const [returnFocus] = useState<DetailDrawerProps['returnFocus']>({
    current: null,
  })
  const [open, setOpen] = useState(true)
  const [width, setWidth] = useState<number>()
  const [description, setDescription] = useState(() =>
    t('activityDescriptionValue'),
  )
  const [filter, setFilter] = useState<Filter>('all')
  const [earlierLoaded, setEarlierLoaded] = useState(false)
  const [pending, setPending] = useState<PendingAction>()
  const [reveal, setReveal] = useState<
    { readonly id: string; readonly marked: boolean } | undefined
  >()
  const [replyCount, setReplyCount] = useState(0)
  const [sentCount, setSentCount] = useState(0)

  function commentMenu(id: string) {
    return (
      <Menu
        label={t('activityCommentActions')}
        align="end"
        trigger={{
          iconOnly: true,
          icon: 'Ellipsis',
          label: t('activityCommentActions'),
        }}
      >
        <MenuItem
          icon="Link"
          onSelect={() => {
            setReveal({ id, marked: true })
          }}
        >
          {t('menuCopyLink')}
        </MenuItem>
        <MenuItem
          icon="X"
          tone="destructive"
          onSelect={() => {
            setPending({ kind: 'delete', id })
          }}
        >
          {t('menuDelete')}
        </MenuItem>
      </Menu>
    )
  }

  function buildEarlier(): readonly ActivityEntry[] {
    return [
      {
        kind: 'change',
        id: 'ch-e1',
        icon: 'Plus',
        actor: maya,
        text: t('activityCreated'),
        time: {
          text: t('activityDaysAgo', { count: 3 }),
          full: t('activityFull1'),
        },
      },
      {
        kind: 'comment',
        id: 'c-earlier-2',
        actor: maya,
        time: {
          text: t('activityDaysAgo', { count: 3 }),
          full: t('activityFull2'),
        },
        body: <MarkdownBody text={t('activityEarlierScope')} />,
        menu: commentMenu('c-earlier-2'),
      },
      {
        kind: 'change',
        id: 'ch-e3',
        icon: 'RefreshCw',
        actor: automation,
        text: t('activityChangedStatus'),
        value: {
          from: { text: t('flowDraft'), hue: 'gray' },
          to: { text: t('gridPlanned'), hue: 'blue' },
        },
        time: {
          text: t('activityDaysAgo', { count: 3 }),
          full: t('activityFull3'),
        },
      },
      {
        kind: 'change',
        id: 'ch-e4',
        icon: 'Flag',
        actor: maya,
        text: t('activitySetMilestone'),
        value: { to: { text: t('gridWinter') } },
        time: {
          text: t('activityDaysAgo', { count: 3 }),
          full: t('activityFull4'),
        },
      },
      {
        kind: 'change',
        id: 'ch-e5',
        icon: 'User',
        actor: maya,
        text: t('activityAssigned'),
        value: { to: { text: leo.name } },
        time: {
          text: t('activityDaysAgo', { count: 3 }),
          full: t('activityFull5'),
        },
      },
      {
        kind: 'comment',
        id: 'c-earlier-6',
        actor: leo,
        time: {
          text: t('activityDaysAgo', { count: 3 }),
          full: t('activityFull6'),
        },
        body: <MarkdownBody text={t('activityEarlierWorker')} />,
        menu: commentMenu('c-earlier-6'),
      },
    ]
  }

  const [entries, setEntries] = useState<readonly ActivityEntry[]>(() => [
    {
      kind: 'group',
      id: 'g-1',
      actor: maya,
      text: t('activityChanges', { count: 4 }),
      time: { text: t('activityYesterday'), full: t('activityFull7') },
      changes: [
        {
          kind: 'change',
          id: 'g-1-a',
          icon: 'Flag',
          actor: maya,
          text: t('activityChangedPriority'),
          value: {
            from: { text: t('gridMedium'), hue: 'orange' },
            to: { text: t('gridHigh'), hue: 'red' },
          },
          time: { text: t('activityYesterday'), full: t('activityFull7') },
        },
        {
          kind: 'change',
          id: 'g-1-b',
          icon: 'Clock',
          actor: maya,
          text: t('activitySetEstimate'),
          value: {
            from: { text: t('activityHours4') },
            to: { text: t('activityHours8') },
          },
          time: { text: t('activityYesterday'), full: t('activityFull7') },
        },
        {
          kind: 'change',
          id: 'g-1-c',
          icon: 'Calendar',
          actor: maya,
          text: t('activityChangedDue'),
          value: {
            from: { text: t('activityDueOld') },
            to: { text: t('activityDueNew') },
          },
          time: { text: t('activityYesterday'), full: t('activityFull7') },
        },
        {
          kind: 'change',
          id: 'g-1-d',
          icon: 'Bookmark',
          actor: maya,
          text: t('activityAddedLabel'),
          value: { to: { text: t('activityExportLabel'), hue: 'teal' } },
          time: { text: t('activityYesterday'), full: t('activityFull7') },
        },
      ],
    },
    {
      kind: 'change',
      id: 'ch-2',
      icon: 'RefreshCw',
      actor: automation,
      text: t('activityMovedStage'),
      value: {
        from: { text: t('gridDesign'), hue: 'gray' },
        to: { text: t('gridDevelopment'), hue: 'blue' },
      },
      time: { text: t('activityYesterday'), full: t('activityFull8') },
    },
    {
      kind: 'comment',
      id: 'c-1',
      actor: leo,
      time: { text: t('activityYesterday'), full: t('activityFull9') },
      edited: t('activityEdited'),
      body: <MarkdownBody text={t('activityComment1')} />,
      menu: commentMenu('c-1'),
    },
    {
      kind: 'change',
      id: 'ch-3',
      icon: 'Check',
      actor: agent,
      text: t('activityBenchmark'),
      value: { to: { text: t('activityBenchmarkValue') } },
      time: {
        text: t('activityHoursAgo', { count: 3 }),
        full: t('activityFull10'),
      },
    },
    {
      kind: 'comment',
      id: 'c-2',
      actor: agent,
      time: {
        text: t('activityHoursAgo', { count: 3 }),
        full: t('activityFull10'),
      },
      body: <MarkdownBody text={t('activityComment2')} />,
    },
    {
      kind: 'change',
      id: 'ch-4',
      icon: 'RefreshCw',
      actor: maya,
      text: t('activityChangedStatus'),
      value: {
        from: { text: t('gridInProgress'), hue: 'blue' },
        to: { text: t('gridReview'), hue: 'purple' },
      },
      time: {
        text: t('activityHoursAgo', { count: 2 }),
        full: t('activityFull11'),
      },
    },
    {
      kind: 'comment',
      id: 'c-3',
      actor: amelia,
      time: {
        text: t('activityHoursAgo', { count: 2 }),
        full: t('activityFull11'),
      },
      body: <MarkdownBody text={t('activityComment3')} />,
      menu: commentMenu('c-3'),
    },
    {
      kind: 'group',
      id: 'g-2',
      actor: leo,
      text: t('activityChanges', { count: 2 }),
      time: {
        text: t('activityHoursAgo', { count: 1 }),
        full: t('activityFull11'),
      },
      changes: [
        {
          kind: 'change',
          id: 'g-2-a',
          icon: 'Link',
          actor: leo,
          text: t('activityLinkedPr'),
          value: { to: { text: t('activityPrValue') } },
          time: {
            text: t('activityHoursAgo', { count: 1 }),
            full: t('activityFull11'),
          },
        },
        {
          kind: 'change',
          id: 'g-2-b',
          icon: 'Bookmark',
          actor: leo,
          text: t('activityUpdatedLabel'),
          value: {
            from: { text: t('activityNeedsReview'), hue: 'yellow' },
            to: { text: t('activityVerified'), hue: 'green' },
          },
          time: {
            text: t('activityHoursAgo', { count: 1 }),
            full: t('activityFull11'),
          },
        },
      ],
    },
    {
      kind: 'change',
      id: 'ch-5',
      icon: 'Check',
      actor: automation,
      text: t('activitySecurityCheck'),
      value: { to: { text: t('activityPassed'), hue: 'green' } },
      time: {
        text: t('activityMinutesAgo', { count: 35 }),
        full: t('activityFull11'),
      },
    },
    {
      kind: 'comment',
      id: 'c-4',
      actor: maya,
      time: {
        text: t('activityMinutesAgo', { count: 18 }),
        full: t('activityFull12'),
      },
      body: <MarkdownBody text={t('activityComment4')} />,
      menu: commentMenu('c-4'),
    },
    {
      kind: 'change',
      id: 'ch-6',
      icon: 'RefreshCw',
      actor: leo,
      text: t('activityChangedStatus'),
      value: {
        from: { text: t('gridReview'), hue: 'purple' },
        to: { text: t('activityReadyRelease'), hue: 'green' },
      },
      time: {
        text: t('activityMinutesAgo', { count: 10 }),
        full: t('activityFull12'),
      },
    },
    {
      kind: 'comment',
      id: 'c-5',
      actor: agent,
      time: {
        text: t('activityMinutesAgo', { count: 5 }),
        full: t('activityFull12'),
      },
      body: <MarkdownBody text={t('activityComment5')} />,
    },
    {
      kind: 'change',
      id: 'ch-7',
      icon: 'Calendar',
      actor: automation,
      text: t('activityScheduled'),
      value: { to: { text: t('activityReleaseSlot') } },
      time: {
        text: t('activityMinutesAgo', { count: 2 }),
        full: t('activityFull12'),
      },
    },
  ])

  const settle = useEffectEvent((action: PendingAction) => {
    setPending(undefined)
    switch (action.kind) {
      case 'earlier':
        setEarlierLoaded(true)
        setEntries((current) => [...buildEarlier(), ...current])
        break
      case 'send':
      case 'retry':
        setEntries((current) =>
          current.map((item) =>
            item.kind === 'comment' && item.id === action.id
              ? {
                  ...item,
                  delivery: undefined,
                  menu: commentMenu(item.id),
                }
              : item,
          ),
        )
        break
      case 'refuse':
        setEntries((current) =>
          current.map((item) =>
            item.kind === 'comment' && item.id === action.id
              ? {
                  ...item,
                  delivery: {
                    state: 'failed',
                    text: t('activityFailed'),
                    actions: [
                      {
                        label: t('drawerRetry'),
                        onSelect: () => {
                          setEntries((list) =>
                            list.map((entry) =>
                              entry.kind === 'comment' && entry.id === action.id
                                ? {
                                    ...entry,
                                    delivery: {
                                      state: 'sending',
                                      text: t('activitySending'),
                                    },
                                  }
                                : entry,
                            ),
                          )
                          setPending({ kind: 'retry', id: action.id })
                        },
                      },
                      {
                        label: t('activityEdit'),
                        onSelect: () => {
                          setEntries((list) =>
                            list.filter((entry) => entry.id !== action.id),
                          )
                        },
                      },
                    ],
                  },
                }
              : item,
          ),
        )
        break
      case 'delete':
        setEntries((current) => current.filter((item) => item.id !== action.id))
        break
    }
  })

  useEffect(() => {
    if (!pending) return
    let active = true
    const stop = boardHold(() => {
      if (active) settle(pending)
    })
    return () => {
      active = false
      stop()
    }
  }, [pending])

  function addOtherComment() {
    const replies = [
      t('activityReply1'),
      t('activityReply2'),
      t('activityReply3'),
    ] as const
    const body = replies[replyCount % replies.length] ?? t('activityReply1')
    const id = 'c-other-' + String(replyCount + 1)
    setReplyCount((n) => n + 1)
    const comment: ActivityComment = {
      kind: 'comment',
      id,
      actor: replyCount % 2 === 0 ? amelia : maya,
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      body: <MarkdownBody text={body} />,
      menu: commentMenu(id),
    }
    setEntries((current) => [...current, comment])
  }

  function deleteAndAdd() {
    const replies = [
      t('activityReply1'),
      t('activityReply2'),
      t('activityReply3'),
    ] as const
    const body = replies[replyCount % replies.length] ?? t('activityReply1')
    const id = 'c-other-' + String(replyCount + 1)
    setReplyCount((n) => n + 1)
    const comment: ActivityComment = {
      kind: 'comment',
      id,
      actor: replyCount % 2 === 0 ? amelia : maya,
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      body: <MarkdownBody text={body} />,
      menu: commentMenu(id),
    }
    setEntries((current) => [
      ...current.filter((item) => item.id !== 'ch-5'),
      comment,
    ])
  }

  function sendOwnComment(refuse: boolean) {
    const id = 'c-own-' + String(sentCount + 1)
    setSentCount((n) => n + 1)
    const comment: ActivityComment = {
      kind: 'comment',
      id,
      actor: leo,
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      body: (
        <MarkdownBody
          text={refuse ? t('activityRefusedComment') : t('activityOwnComment')}
        />
      ),
      delivery: { state: 'sending', text: t('activitySending') },
    }
    setEntries((current) => [...current, comment])
    setReveal({ id, marked: false })
    setPending({ kind: refuse ? 'refuse' : 'send', id })
  }

  const visibleEntries =
    filter === 'all'
      ? entries
      : filter === 'comments'
        ? entries.filter((entry) => entry.kind === 'comment')
        : entries.filter((entry) => entry.kind !== 'comment')

  return (
    <ViewFrame>
      <DetailDrawer
        open={open}
        onOpenChange={setOpen}
        title={t('activityItemTitle')}
        itemKey="WEB-1042"
        width={width}
        onWidthChange={setWidth}
        returnFocus={returnFocus}
        labels={{ close: t('close'), resize: t('drawerResize') }}
        breadcrumb={
          <Breadcrumb
            label={t('pathLabel')}
            more={t('pathMore')}
            items={[
              { id: 'project', text: t('drawerProject') },
              { id: 'item', text: t('activityItemKey') },
            ]}
          />
        }
        actions={
          <IconButton
            icon="Link"
            label={t('activityJumpEarlier')}
            onClick={() => {
              setReveal({ id: 'c-earlier-2', marked: true })
            }}
          />
        }
      >
        <DrawerBody
          footer={
            <DrawerFooterBar>
              <Button size="sm" onClick={addOtherComment}>
                {t('activityOtherComment')}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={pending !== undefined}
                onClick={() => {
                  sendOwnComment(false)
                }}
              >
                {t('activitySendComment')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending !== undefined}
                onClick={() => {
                  sendOwnComment(true)
                }}
              >
                {t('activitySendRefused')}
              </Button>
              <Button size="sm" variant="ghost" onClick={deleteAndAdd}>
                {t('activityDeleteAndAdd')}
              </Button>
            </DrawerFooterBar>
          }
        >
          <ItemBody>
            <Textarea
              fit="content"
              label={t('activityDescriptionLabel')}
              value={description}
              onValueChange={setDescription}
            />
            <Tabs
              variant="segmented"
              value={filter}
              onValueChange={(next) => {
                if (next === 'all' || next === 'comments' || next === 'changes')
                  setFilter(next)
              }}
            >
              <TabList label={t('activityFilterLabel')}>
                <Tab value="all">{t('activityFilterAll')}</Tab>
                <Tab value="comments">{t('activityFilterComments')}</Tab>
                <Tab value="changes">{t('activityFilterChanges')}</Tab>
              </TabList>
            </Tabs>
            <ActivityFeed
              key={filter}
              label={t('tabActivity')}
              entries={visibleEntries}
              earlier={
                earlierLoaded
                  ? undefined
                  : {
                      label: t('activityEarlier'),
                      pending:
                        pending?.kind === 'earlier'
                          ? t('activityEarlierPending')
                          : undefined,
                      onSelect: () => {
                        setPending({ kind: 'earlier' })
                      },
                    }
              }
              unread={{ from: 'c-5', text: t('activityNew') }}
              reveal={reveal}
              latestText={(count) => t('activityLatest', { count })}
              toText={t('activityTo')}
              emptyText={t('activityEmpty')}
            />
          </ItemBody>
        </DrawerBody>
      </DetailDrawer>
    </ViewFrame>
  )
}

function StatesDemo() {
  const t = useMessages()
  const { maya, leo, agent, automation } = useActors()
  const [retried, setRetried] = useState(false)
  const [marked] = useState({ id: 'state-agent', marked: true })

  const openGroupChanges: readonly ActivityChange[] = [
    {
      kind: 'change',
      id: 'st-g2-a',
      icon: 'Flag',
      actor: leo,
      text: t('activityChangedPriority'),
      value: {
        from: { text: t('gridLow'), hue: 'gray' },
        to: { text: t('gridHigh'), hue: 'red' },
      },
      time: {
        text: t('activityMinutesAgo', { count: 14 }),
        full: t('activityFull11'),
      },
    },
    {
      kind: 'change',
      id: 'st-g2-b',
      icon: 'Bookmark',
      actor: leo,
      text: t('activityAddedLabel'),
      value: { to: { text: t('activityExportLabel'), hue: 'teal' } },
      time: {
        text: t('activityMinutesAgo', { count: 12 }),
        full: t('activityFull11'),
      },
    },
  ]

  const closedGroup: ActivityGroup = {
    kind: 'group',
    id: 'state-group-closed',
    actor: maya,
    text: t('activityChanges', { count: 3 }),
    time: {
      text: t('activityHoursAgo', { count: 2 }),
      full: t('activityFull10'),
    },
    changes: [
      {
        kind: 'change',
        id: 'st-g1-a',
        icon: 'User',
        actor: maya,
        text: t('activityAssigned'),
        value: { to: { text: leo.name } },
        time: {
          text: t('activityHoursAgo', { count: 2 }),
          full: t('activityFull10'),
        },
      },
      {
        kind: 'change',
        id: 'st-g1-b',
        icon: 'Flag',
        actor: maya,
        text: t('activitySetMilestone'),
        value: { to: { text: t('gridWinter') } },
        time: {
          text: t('activityHoursAgo', { count: 2 }),
          full: t('activityFull10'),
        },
      },
      {
        kind: 'change',
        id: 'st-g1-c',
        icon: 'Clock',
        actor: maya,
        text: t('activitySetEstimate'),
        value: { to: { text: t('activityHours8') } },
        time: {
          text: t('activityHoursAgo', { count: 2 }),
          full: t('activityFull10'),
        },
      },
    ],
  }

  const openGroup: ActivityGroup = {
    kind: 'group',
    id: 'state-group-open',
    actor: leo,
    text: t('activityChanges', { count: openGroupChanges.length }),
    time: {
      text: t('activityMinutesAgo', { count: 12 }),
      full: t('activityFull11'),
    },
    changes: openGroupChanges,
  }

  const entries: readonly ActivityEntry[] = [
    {
      kind: 'comment',
      id: 'state-member',
      actor: maya,
      time: {
        text: t('activityHoursAgo', { count: 3 }),
        full: t('activityFull10'),
      },
      edited: t('activityEdited'),
      body: <MarkdownBody text={t('activityComment1')} />,
      menu: (
        <Menu
          label={t('activityCommentActions')}
          align="end"
          trigger={{
            iconOnly: true,
            icon: 'Ellipsis',
            label: t('activityCommentActions'),
          }}
        >
          <MenuItem icon="Link">{t('menuCopyLink')}</MenuItem>
          <MenuItem icon="X" tone="destructive">
            {t('menuDelete')}
          </MenuItem>
        </Menu>
      ),
    },
    {
      kind: 'change',
      id: 'state-hue',
      icon: 'RefreshCw',
      actor: maya,
      text: t('activityChangedStatus'),
      value: {
        from: { text: t('gridPlanned'), hue: 'blue' },
        to: { text: t('gridInProgress'), hue: 'purple' },
      },
      time: {
        text: t('activityHoursAgo', { count: 2 }),
        full: t('activityFull10'),
      },
    },
    {
      kind: 'change',
      id: 'state-plain',
      icon: 'Clock',
      actor: agent,
      text: t('activitySetEstimate'),
      value: {
        from: { text: t('activityHours4') },
        to: { text: t('activityHours8') },
      },
      time: {
        text: t('activityHoursAgo', { count: 2 }),
        full: t('activityFull10'),
      },
    },
    {
      kind: 'change',
      id: 'state-cut',
      icon: 'Bookmark',
      actor: automation,
      text: t('activityUpdatedLabel'),
      value: {
        from: { text: t('activityCutTag'), hue: 'orange' },
        to: { text: t('activityCutValue') },
      },
      time: {
        text: t('activityHoursAgo', { count: 2 }),
        full: t('activityFull10'),
      },
    },
    closedGroup,
    openGroup,
    {
      kind: 'comment',
      id: 'state-agent',
      actor: agent,
      time: {
        text: t('activityMinutesAgo', { count: 8 }),
        full: t('activityFull12'),
      },
      body: <MarkdownBody text={t('activityComment2')} />,
    },
    {
      kind: 'comment',
      id: 'state-automation',
      actor: automation,
      time: {
        text: t('activityMinutesAgo', { count: 5 }),
        full: t('activityFull12'),
      },
      body: <MarkdownBody text={t('activityAutoComment')} />,
    },
    {
      kind: 'comment',
      id: 'state-long',
      actor: {
        kind: 'member',
        memberId: 'long-name',
        name: t('activityLongName'),
      },
      time: {
        text: t('activityMinutesAgo', { count: 3 }),
        full: t('activityFull12'),
      },
      body: <MarkdownBody text={t('activityLongUrl')} />,
    },
    {
      kind: 'comment',
      id: 'state-sending',
      actor: leo,
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      body: <MarkdownBody text={t('activityStateSendingBody')} />,
      delivery: { state: 'sending', text: t('activitySending') },
    },
    {
      kind: 'comment',
      id: 'state-failed',
      actor: leo,
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      body: <MarkdownBody text={t('activityStateFailedBody')} />,
      delivery: retried
        ? undefined
        : {
            state: 'failed',
            text: t('activityFailed'),
            actions: [
              {
                label: t('drawerRetry'),
                onSelect: () => {
                  setRetried(true)
                },
              },
              {
                label: t('activityEdit'),
                onSelect: () => {
                  setRetried(false)
                },
              },
            ],
          },
    },
  ]

  return (
    <ItemBody>
      <ActivityFeed
        label={t('tabActivity')}
        entries={entries}
        unread={{ from: 'state-long', text: t('activityNew') }}
        reveal={marked}
        latestText={(count) => t('activityLatest', { count })}
        toText={t('activityTo')}
        emptyText={t('activityEmpty')}
      />
    </ItemBody>
  )
}

function EmptyDemo() {
  const t = useMessages()
  return (
    <ItemBody>
      <ActivityFeed
        label={t('tabActivity')}
        entries={[]}
        latestText={(count) => t('activityLatest', { count })}
        toText={t('activityTo')}
        emptyText={t('activityEmpty')}
      />
    </ItemBody>
  )
}

function TrackedText({
  id,
  text,
  record,
}: {
  id: number
  text: string
  record?: ((id: number) => void) | undefined
}) {
  record?.(id)
  return <p>{text}</p>
}

function ScaleDemo({ record }: { record?: (id: number) => void }) {
  const t = useMessages()
  const { maya } = useActors()
  const [nextId, setNextId] = useState(501)
  const [firstId, setFirstId] = useState(1)

  function makeEntry(id: number): ActivityComment {
    const text = t('activityScaleText', { id })
    return {
      kind: 'comment',
      id: String(id),
      actor: maya,
      body: <TrackedText id={id} text={text} record={record} />,
      time: {
        text: t('activityMinutesAgo', { count: (id % 59) + 1 }),
        full: t('activityScaleFull', {
          minutes: String(id % 60).padStart(2, '0'),
        }),
      },
    }
  }

  const [entries, setEntries] = useState<readonly ActivityEntry[]>(() =>
    Array.from({ length: 500 }, (_, i) => makeEntry(i + 1)),
  )

  return (
    <ItemBody>
      <Inline className="gap-2">
        <Button
          size="sm"
          onClick={() => {
            const id = nextId
            setNextId(id + 1)
            setEntries((current) => [...current, makeEntry(id)])
          }}
        >
          {t('activityAppendEntry')}
        </Button>
        <Button
          size="sm"
          onClick={() => {
            const start = firstId - 10
            setFirstId(start)
            setEntries((current) => [
              ...Array.from({ length: 10 }, (_, i) => makeEntry(start + i)),
              ...current,
            ])
          }}
        >
          {t('activityPrependEntries')}
        </Button>
      </Inline>
      <ActivityFeed
        label={t('tabActivity')}
        entries={entries}
        latestText={(count) => t('activityLatest', { count })}
        toText={t('activityTo')}
        emptyText={t('activityEmpty')}
      />
    </ItemBody>
  )
}

function GrowingGroupDemo() {
  const t = useMessages()
  const { maya } = useActors()
  const [count, setCount] = useState(2)
  const changes: ActivityChange[] = Array.from({ length: count }, (_, i) => ({
    kind: 'change',
    id: 'grow-' + String(i + 1),
    icon: 'Check',
    actor: maya,
    text: t('activityScaleText', { id: i + 1 }),
    time: {
      text: t('activityMinutesAgo', { count: i + 1 }),
      full: t('activityFull12'),
    },
  }))
  const entries: readonly ActivityEntry[] = [
    {
      kind: 'group',
      id: 'grow-group',
      actor: maya,
      text: t('activityChanges', { count }),
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      changes,
    },
  ]
  return (
    <ItemBody>
      <ActivityFeed
        label={t('tabActivity')}
        entries={entries}
        latestText={(n) => t('activityLatest', { count: n })}
        toText={t('activityTo')}
        emptyText={t('activityEmpty')}
      />
      <Inline>
        <Button
          size="sm"
          onClick={() => {
            setCount((n) => n + 1)
          }}
        >
          {t('activityAppendEntry')}
        </Button>
      </Inline>
    </ItemBody>
  )
}

const meta = {
  title: 'UI/Activity',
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

export const Feed: Story = {
  render: () => <FeedDemo />,
  play: async ({ canvas, userEvent }) => {
    const drawer = await canvas.findByRole('dialog')
    const list = within(drawer).getByRole('list', { name: /Activity|动态/ })
    await waitFor(async () => {
      await expect(list).toBeVisible()
    })
    const articles = within(list).getAllByRole('article')
    await expect(articles).toHaveLength(5)
    await expect(articles[0]).toHaveAccessibleName(/Leo Park|林予安/)
    await expect(articles[1]).toHaveAccessibleName(/Release agent|发布助手/)
    await expect(articles[2]).toHaveAccessibleName(/Amelia Chen|陈佳宁/)
    await expect(articles[3]).toHaveAccessibleName(/Maya Patel|周明远/)
    await expect(articles[4]).toHaveAccessibleName(/Release agent|发布助手/)

    await userEvent.click(
      within(drawer).getByRole('tab', { name: /Comments|评论/ }),
    )
    const commentsList = within(drawer).getByRole('list', {
      name: /Activity|动态/,
    })
    // Five comments, and the list with two items in one of them.
    await expect(within(commentsList).getAllByRole('listitem')).toHaveLength(7)
    await userEvent.click(
      within(drawer).getByRole('tab', { name: /Changes|变更/ }),
    )
    const changesList = within(drawer).getByRole('list', {
      name: /Activity|动态/,
    })
    await expect(within(changesList).queryAllByRole('article')).toHaveLength(0)
    await userEvent.click(within(drawer).getByRole('tab', { name: /All|全部/ }))
    const allList = within(drawer).getByRole('list', { name: /Activity|动态/ })
    await expect(within(allList).getAllByRole('article')).toHaveLength(5)
  },
}

export const States: Story = {
  render: () => <StatesDemo />,
  play: async ({ canvas, userEvent }) => {
    const list = canvas.getByRole('list', { name: /Activity|动态/ })
    // Eleven entries, and the list with two items in one of them.
    await expect(within(list).getAllByRole('listitem')).toHaveLength(13)

    // Screen readers hear the full timestamp and the separator word between values.
    await expect(
      within(list).getAllByText(/December 21, 2026|2026 年 12 月 21 日/).length,
    ).toBeGreaterThan(0)
    await expect(
      within(list).getAllByText(/^(?:to|改为)$/).length,
    ).toBeGreaterThan(0)

    // Comments are articles named by their author, in oldest-first order.
    const articles = within(list).getAllByRole('article')
    await expect(articles).toHaveLength(6)
    await expect(articles[0]).toHaveAccessibleName(/Maya Patel|周明远/)
    await expect(articles[1]).toHaveAccessibleName(/Release agent|发布助手/)
    await expect(articles[2]).toHaveAccessibleName(
      /Workflow automation|自动化规则/,
    )

    // Group starts closed, opens on click, and closes again.
    const groupButton = within(list).getByRole('button', {
      name: /made 2 changes|进行了 2 项变更/,
    })
    await expect(groupButton).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(groupButton)
    await expect(groupButton).toHaveAttribute('aria-expanded', 'true')
    await expect(within(list).getByText(/added label|添加了标签/)).toBeVisible()
    await userEvent.click(groupButton)
    await expect(groupButton).toHaveAttribute('aria-expanded', 'false')
    await expect(groupButton).toHaveFocus()

    // Uncut plain values carry no tabIndex and do not take focus when pressed;
    // cut values become keyboard-focusable and expose their full text in a tooltip.
    const uncutMatches = within(list).getAllByText(/4 hours|4 小时/)
    for (const match of uncutMatches) {
      await expect(match).not.toHaveAttribute('tabindex')
    }
    const uncut = uncutMatches.at(-1)
    await expect(uncut).toBeDefined()
    if (uncut !== undefined) {
      await userEvent.click(uncut)
      await expect(uncut).not.toHaveFocus()
    }
    await userEvent.tab()
    await expect(
      within(list).getByRole('button', {
        name: /Comment actions|评论操作/,
      }),
    ).toHaveFocus()
    const cutTag = await within(list).findByRole('button', {
      name: /Q4 enterprise export|第四季度企业级表格导出/,
    })
    await userEvent.tab()
    await expect(cutTag).toHaveFocus()
    await userEvent.tab()
    await waitFor(async () => {
      await expect(canvas.getByRole('tooltip')).toHaveTextContent(
        /Cross-platform keyboard navigation|第四季度跨端键盘导航/,
      )
    })

    // Failed comment announces its reason once and offers its actions.
    const alert = within(list).getByRole('alert')
    await expect(alert).toHaveTextContent(/Could not post|评论发送失败/)
    await expect(
      within(list).getByText(
        /Could not reach the release|暂未同步到发布检查清单/,
      ),
    ).toBeVisible()
    const edit = within(list).getByRole('button', { name: /^Edit$|^编辑$/ })
    await expect(edit).toBeVisible()
    await userEvent.click(
      within(list).getByRole('button', { name: /^Try again$|^重试$/ }),
    )
    await waitFor(async () => {
      await expect(within(list).queryByRole('alert')).toBeNull()
    })
  },
}

export const Empty: Story = {
  render: () => <EmptyDemo />,
  play: async ({ canvas }) => {
    const list = canvas.getByRole('list', { name: /Activity|动态/ })
    await expect(within(list).queryAllByRole('listitem')).toHaveLength(0)
    await expect(canvas.getByText(/No activity yet|暂无动态/)).toBeVisible()
  },
}

export const Append: Story = {
  render: () => <ScaleDemo />,
  play: async ({ args, mount, userEvent }) => {
    const renders: number[] = []
    function record(id: number) {
      renders.push(id)
    }
    const canvas = await mount(
      <StoryLocale key={args.locale} locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <ScaleDemo record={record} />
        </Scope>
      </StoryLocale>,
    )
    await expect(renders).toHaveLength(500)
    const afterInitial = renders.length
    await userEvent.click(
      canvas.getByRole('button', { name: /Append entry|追加一条动态/ }),
    )
    await expect(renders.slice(afterInitial)).toEqual([501])
    await expect(canvas.getByText(/#501/)).toBeInTheDocument()

    const afterAppend = renders.length
    await userEvent.click(
      canvas.getByRole('button', { name: /Prepend entries|前插更早动态/ }),
    )
    await expect(renders.slice(afterAppend)).toEqual([
      -9, -8, -7, -6, -5, -4, -3, -2, -1, 0,
    ])
  },
}

export const GroupGrowth: Story = {
  render: () => <GrowingGroupDemo />,
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', {
      name: /made 2 changes|进行了 2 项变更/,
    })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByText(/#2/)).toBeVisible()

    // Adding a change to an open group keeps it open.
    await userEvent.click(
      canvas.getByRole('button', { name: /Append entry|追加一条动态/ }),
    )
    const grown = canvas.getByRole('button', {
      name: /made 3 changes|进行了 3 项变更/,
    })
    await expect(grown).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByText(/#3/)).toBeVisible()

    // Closing it and adding another change keeps it closed.
    await userEvent.click(grown)
    await expect(grown).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(
      canvas.getByRole('button', { name: /Append entry|追加一条动态/ }),
    )
    await expect(
      canvas.getByRole('button', { name: /made 4 changes|进行了 4 项变更/ }),
    ).toHaveAttribute('aria-expanded', 'false')
  },
}
