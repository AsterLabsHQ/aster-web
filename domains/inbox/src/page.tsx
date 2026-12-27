import { useLocale, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/inbox'
import {
  Button,
  EmptyState,
  LoadMore,
  Notice,
  NoticeGroup,
  NoticeList,
  PageHeader,
  PlaceSkeleton,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  useListFocus,
  useToast,
  type DetailDrawerProps,
  type NavTarget,
} from '@aster/ui'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import type { InboxApi, Notification } from './api'
import { byDay, type Day } from './days'
import { NoticeMark } from './mark'
import { noticeTexts, type AccessDestination, type Names } from './texts'
import { isUnread, useInbox } from './use-inbox'

type FocusRef = ReturnType<typeof useListFocus>['attach']
type Place = { readonly projectId: string; readonly recordId: string }

// The item of a message that the page asks to show beside it.
export type OpenedNotice = {
  // The place stays while the drawer slides out.
  readonly open: boolean
  readonly place: Place
  readonly onClose: () => void
  readonly onChanged: () => void
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>

export type InboxPageProps = {
  readonly api: InboxApi
  readonly onTitle: (title: string) => void
  readonly names: Names
  // The project list could not be read, so item links are unavailable.
  readonly onRetryNames?: (() => void) | undefined
  // A record needs a visible project. Access requests have their own links.
  readonly linkTo: (place: Place | AccessDestination) => NavTarget | undefined
  readonly renderItem: (opened: OpenedNotice) => ReactNode
}

function placeOf(one: Notification): Place | undefined {
  const { projectId, recordId } = one
  if (projectId === undefined || recordId === undefined) return undefined
  return 'content' in one && one.content.link?.recycleBin === true
    ? undefined
    : { projectId, recordId }
}

// What happened that concerns the member who is signed in, the newest first.
export function InboxPage({
  api,
  onTitle,
  names,
  onRetryNames,
  linkTo,
  renderItem,
}: InboxPageProps) {
  const t = useMessages()
  const { show } = useToast()
  const title = t('inbox')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const inbox = useInbox({
    api,
    unreadOnly: filter === 'unread',
    onRefused: () => {
      show({
        id: 'inbox',
        tone: 'destructive',
        title: t('inboxNotSaved'),
      })
    },
  })
  const focus = useListFocus()
  const [opened, setOpened] = useState<{
    readonly id: string
    readonly place: Place
    readonly open: boolean
    readonly focus: object
  }>()
  function open(one: Notification, place: Place) {
    inbox.read(one)
    setOpened({ id: one.id, place, open: true, focus: {} })
  }
  return (
    <Tabs
      value={filter}
      onValueChange={(next) => {
        if (next === 'all' || next === 'unread') setFilter(next)
      }}
    >
      <PageHeader
        title={title}
        tabs={
          <TabList label={t('inboxFilter')}>
            <Tab value="all">{t('inboxAll')}</Tab>
            <Tab value="unread">{t('inboxUnread')}</Tab>
          </TabList>
        }
        actions={
          <Button
            size="sm"
            variant="ghost"
            icon="Check"
            disabled={inbox.unread === 0 || inbox.busy}
            onClick={inbox.readAll}
          >
            {t('inboxReadAll')}
          </Button>
        }
      />
      <TabPanel value={filter} focusable={false}>
        <Messages
          key={filter}
          inbox={inbox}
          filter={filter}
          names={names}
          onRetryNames={onRetryNames}
          linkTo={linkTo}
          opened={opened?.id}
          focusRef={focus.attach}
          onOpen={open}
        />
      </TabPanel>
      {opened &&
        renderItem({
          open: opened.open,
          place: opened.place,
          focusRequest: opened.focus,
          returnFocus: focus.ref,
          onClose: () => {
            setOpened({ ...opened, open: false })
          },
          // The messages say what others did. Nothing here changes with the item.
          onChanged: () => undefined,
        })}
    </Tabs>
  )
}

function Failure({ onRetry }: { onRetry: () => void }) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleAlert"
      title={t('placesFailed')}
      description={t('invitationFailedDetail')}
      action={{ label: t('drawerRetry'), onClick: onRetry }}
    />
  )
}

function Messages({
  inbox: { answer, more, read, seen, today },
  filter,
  names,
  onRetryNames,
  linkTo,
  opened,
  focusRef,
  onOpen,
}: Pick<InboxPageProps, 'names' | 'onRetryNames' | 'linkTo'> & {
  inbox: ReturnType<typeof useInbox>
  filter: 'all' | 'unread'
  opened: string | undefined
  focusRef: FocusRef
  onOpen: (one: Notification, place: Place) => void
}) {
  const t = useMessages()
  const textsOf = noticeTexts(t, names, useLocale(), useMomentTexts(today))
  function dayName(name: Day['name']) {
    switch (name) {
      case 'today':
        return t('inboxToday')
      case 'yesterday':
        return t('inboxYesterday')
      case 'earlier':
        return t('inboxEarlier')
    }
  }
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed') return <Failure onRetry={answer.onRetry} />
  if (onRetryNames) return <Failure onRetry={onRetryNames} />
  const items = answer.value.flatMap((page) => page.items)
  if (items.length === 0)
    return filter === 'unread' ? (
      <EmptyState
        level={2}
        icon="CircleCheck"
        title={t('inboxDone')}
        description={t('inboxDoneDetail')}
      />
    ) : (
      <EmptyState
        level={2}
        icon="Inbox"
        title={t('inboxNone')}
        description={t('inboxNoneDetail')}
      />
    )
  return (
    <NoticeList>
      {byDay(items, today).map((day) => (
        <NoticeGroup key={day.name} title={dayName(day.name)}>
          {day.items.map((one) => (
            <Message
              key={one.id}
              one={one}
              unread={isUnread(one, seen)}
              texts={textsOf(one)}
              day={day.name}
              linkTo={linkTo}
              focusRef={one.id === opened ? focusRef : undefined}
              onOpen={onOpen}
              onRead={read}
            />
          ))}
        </NoticeGroup>
      ))}
      <LoadMore
        more={more}
        labels={{
          load: t('inboxMore'),
          failed: t('inboxMoreFailed'),
          all: t('inboxMoreAll'),
        }}
      />
    </NoticeList>
  )
}

function Message({
  one,
  unread,
  texts: { icon, title, details, origin, moment, destination },
  day,
  linkTo,
  focusRef,
  onOpen,
  onRead,
}: Pick<InboxPageProps, 'linkTo'> & {
  one: Notification
  unread: boolean
  texts: ReturnType<ReturnType<typeof noticeTexts>>
  day: Day['name']
  focusRef: FocusRef | undefined
  onOpen: (one: Notification, place: Place) => void
  onRead: (one: Notification) => void
}) {
  const t = useMessages()
  const place = placeOf(one)
  const target = destination ?? place
  const page = target && linkTo(target)
  // The headings name only the last two days.
  const time = day === 'earlier' ? moment.text : moment.time
  function follow() {
    if (place) onOpen(one, place)
    else if (page) {
      onRead(one)
      page.onFollow()
    }
  }
  return (
    <Notice
      to={page && { href: page.href, onFollow: follow }}
      focusRef={focusRef}
      mark={<NoticeMark one={one} icon={icon} />}
      title={title}
      details={details}
      origin={origin}
      time={{ text: time, full: moment.full }}
      unread={unread}
      labels={{ unread: t('inboxUnread'), read: t('inboxRead') }}
      onRead={() => {
        onRead(one)
      }}
    />
  )
}
