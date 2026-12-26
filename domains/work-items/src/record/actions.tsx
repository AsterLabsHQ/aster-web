import { useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { defer, useDeferred } from '@aster/platform'
import {
  Button,
  CountedToggle,
  Description,
  Menu,
  MenuItem,
  MenuSeparator,
  NoticeBar,
  Spinner,
  Stack,
  useOpening,
  type ButtonProps,
  type CalendarDate,
  type MenuProps,
} from '@aster/ui'
import { Fragment, useRef, type ReactNode } from 'react'
import type { RecordDetail } from './api'
import { actionsFor, lifecycle, type MenuAction } from './lifecycle'
import {
  useFollowing,
  useLifecycle,
  useReasons,
  type ItemActions,
  type ActionDialogProps,
} from './use-lifecycle'

type Command = Exclude<MenuAction, { kind: 'copy' }>
type Question = Command | 'followers'
const dialogs = defer(async () => (await import('./dialogs')).ActionDialog)

function DialogPart({ dialog, item, detail, submit }: ActionDialogProps) {
  const answer = useDeferred(dialogs)
  const t = useMessages()
  if (answer.state === 'loading') return <Spinner label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <Button size="sm" onClick={answer.onRetry}>
        {t('drawerRetry')}
      </Button>
    )
  const Dialog = answer.value
  return <Dialog dialog={dialog} item={item} detail={detail} submit={submit} />
}

// One set of controls in the drawer header and on the dedicated page.
export function RecordActions({
  item,
  detail,
  href,
  onLeave,
}: {
  item: ItemActions
  detail: RecordDetail
  href: string
  onLeave: () => void
}) {
  const t = useMessages()
  const { count, followed, pending, toggle } = useFollowing(item, detail)
  const follow = followed ? lifecycle.unfollow : lifecycle.follow
  const { act, submit, copy } = useLifecycle(item, onLeave)
  const { start, now } = useOpening<Question>()
  const more = useRef<NonNullable<MenuProps['triggerRef']>['current']>(null)
  const number = useRef<NonNullable<ButtonProps['triggerRef']>['current']>(null)
  const menu = t('itemMore')
  function choose(action: MenuAction) {
    if (action.kind === 'copy') copy(href)
    else if (action.ask === 'nothing') act(action)
    else start(action, more)
  }
  return (
    <>
      <CountedToggle
        icon={follow.icon}
        label={t(follow.text)}
        pressed={followed}
        disabled={pending}
        count={t('badgeCount', { count })}
        countLabel={t('itemFollowers', { count })}
        countRef={number}
        onToggle={toggle}
        onCount={() => {
          start('followers', number)
        }}
      />
      <Menu
        label={menu}
        align="end"
        triggerRef={more}
        trigger={{ iconOnly: true, icon: 'Ellipsis', label: menu }}
      >
        {actionsFor(detail.lifecycleActions).map((action) => (
          <Fragment key={action.kind}>
            {action.tone === 'destructive' && <MenuSeparator />}
            <MenuItem
              icon={action.icon}
              tone={action.tone}
              onSelect={() => {
                choose(action)
              }}
            >
              {t(action.text)}
            </MenuItem>
          </Fragment>
        ))}
      </Menu>
      {now && (
        <DialogPart
          key={now.number}
          dialog={now}
          item={item}
          detail={detail}
          submit={submit}
        />
      )}
    </>
  )
}

function Reason({
  item,
  typeId,
  reasonId,
}: {
  item: ItemActions
  typeId: string
  reasonId: string
}) {
  const t = useMessages()
  const answer = useReasons(item.api, item.place.projectId, typeId)
  if (answer.state === 'loading') return <Spinner label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <Button size="sm" onClick={answer.onRetry}>
        {t('drawerRetry')}
      </Button>
    )
  const reason = answer.value.find(({ id }) => id === reasonId)
  return <Description>{reason?.name ?? t('itemFormerReason')}</Description>
}

export function RecordBars({
  item,
  detail,
  today,
  act,
}: {
  item: ItemActions
  detail: RecordDetail
  today: CalendarDate
  act: ReturnType<typeof useLifecycle>['act']
}) {
  const t = useMessages()
  const moment = useMomentTexts(today)
  const {
    record: { archivedAt, freeze, termination, typeId },
    members,
    lifecycleActions,
  } = detail
  function date(at: string) {
    return moment(new Date(at)).full
  }
  function by(state: { at: string; memberId?: string }) {
    return {
      name:
        members.find(({ id }) => id === state.memberId)?.name ??
        t('itemFormerMember'),
      date: date(state.at),
    }
  }
  function bar(
    begin: Command,
    end: Command,
    text: string,
    note?: string,
    reason?: ReactNode,
  ) {
    return (
      <NoticeBar
        icon={begin.icon}
        label={text}
        text={text}
        detail={
          reason === undefined ? (
            note
          ) : (
            <Stack className="gap-1">
              {reason}
              {note}
            </Stack>
          )
        }
      >
        {lifecycleActions.includes(end.kind) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              act(end)
            }}
          >
            {t(end.text)}
          </Button>
        )}
      </NoticeBar>
    )
  }
  function notice(end: Command) {
    switch (end.ends) {
      case 'freeze':
        return (
          freeze &&
          bar(lifecycle.freeze, end, t('itemFrozenBy', by(freeze)), freeze.note)
        )
      case 'termination':
        return (
          termination &&
          bar(
            lifecycle.terminate,
            end,
            t('itemTerminatedBy', by(termination)),
            termination.note,
            termination.reasonId === undefined ? undefined : (
              <Reason
                item={item}
                typeId={typeId}
                reasonId={termination.reasonId}
              />
            ),
          )
        )
      case undefined:
        return null
    }
  }
  return (
    <>
      {archivedAt !== undefined &&
        bar(
          lifecycle.archive,
          lifecycle.unarchive,
          t('itemArchivedOn', { date: date(archivedAt) }),
          t('itemArchivedDetail'),
        )}
      {notice(lifecycle.unfreeze)}
      {notice(lifecycle.resume)}
    </>
  )
}
