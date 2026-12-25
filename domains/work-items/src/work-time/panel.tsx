import { useMessages } from '@aster/i18n'
import {
  ActionList,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorMessage,
  Inline,
  MenuItem,
  PlaceSkeleton,
  Stack,
  Tag,
  type ActionRow,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { WorkTimeApi, WorkTimeEntry } from './api'
import { WorkTimeDialog } from './dialog'
import { entriesOf, minutesOf } from './duration'
import { formatDuration } from './texts'
import { isOutdated, useWorkTime } from './use-work-time'

export type WorkTimePanelProps = {
  readonly api: WorkTimeApi
  readonly place: RecordPlace
  // The member who is signed in.
  readonly me: string
  // This person may not log, edit or void work time.
  readonly readOnly: boolean
  // Whether the type configures team work time summaries.
  readonly teamSummary: boolean
}

type DialogState = {
  // Each opening starts with a new form, also while the last one fades out.
  readonly number: number
  readonly open: boolean
  readonly entry?: WorkTimeEntry | undefined
  readonly fromEmpty?: boolean
  readonly saved?: boolean
  readonly outdated?: boolean
  readonly returnFocus?: FormDialogProps['returnFocus']
}

function MoreButton({
  more,
}: {
  readonly more:
    | {
        readonly busy: boolean
        readonly failed: boolean
        readonly onLoad: () => void
      }
    | undefined
}) {
  const t = useMessages()
  return (
    more && (
      <Button
        variant="ghost"
        disabled={more.busy}
        keepsFocus
        onClick={more.onLoad}
      >
        {more.failed ? t('inboxMoreFailed') : t('inboxMore')}
      </Button>
    )
  )
}

export function WorkTimePanel({
  api,
  place,
  me,
  readOnly,
  teamSummary,
}: WorkTimePanelProps) {
  const t = useMessages()
  const {
    pages,
    summary,
    noteOf,
    create,
    update,
    voidEntry,
    refreshAll,
    refreshSummary,
  } = useWorkTime(api, place, me, teamSummary)
  const [dialog, setDialog] = useState<DialogState>()
  const [addFocus, setAddFocus] = useState<object>()
  const [voiding, setVoiding] = useState<WorkTimeEntry>()
  const [answered, setAnswered] = useState<'no' | 'yes'>()

  function openDialog(next: Omit<DialogState, 'open' | 'number'>) {
    setDialog((last) => ({
      ...next,
      open: true,
      number: (last?.number ?? 0) + 1,
    }))
  }
  function askVoid(entry: WorkTimeEntry) {
    if (voiding && answered === 'yes') voidEntry(voiding)
    setVoiding(entry)
    setAnswered(undefined)
  }

  if (pages.answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />

  if (pages.answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={t('workTimeFailed')}
        description={t('invitationFailedDetail')}
        action={{
          label: t('drawerRetry'),
          onClick: () => {
            if (pages.answer.state === 'failed') pages.answer.onRetry()
            if (summary.state === 'failed') summary.onRetry()
            else if (teamSummary) void refreshSummary()
          },
        }}
      />
    )

  const items = entriesOf(pages.answer.value)
  const summaryData =
    teamSummary && summary.state === 'ready' ? summary.value : undefined
  const summaryResolved = !teamSummary || summary.state === 'ready'

  // With summary access use the server aggregate; without it sum loaded pages only when complete.
  const myTotal =
    summaryData !== undefined && summaryData !== null
      ? (summaryData.groups.find(({ memberId }) => memberId === me)
          ?.totalMinutes ?? 0)
      : summaryResolved && pages.more === undefined
        ? items.reduce((sum, entry) => sum + minutesOf(entry), 0)
        : undefined
  const teamTotal =
    summaryData !== undefined && summaryData !== null
      ? summaryData.totalMinutes
      : undefined

  const rows: readonly ActionRow[] = items.map((entry) => ({
    id: entry.id,
    name: t('viewDate', { date: entry.workDate }),
    meta: formatDuration(t, entry.minutes),
    ...(entry.nodeId !== undefined && { detail: t('workTimeOnNode') }),
    ...(entry.description !== undefined &&
      entry.description !== '' && {
        body: {
          text: entry.description,
          expandLabel: t('workTimeExpand'),
          collapseLabel: t('workTimeCollapse'),
        },
      }),
    ...noteOf(entry.id),
    ...(!readOnly && {
      menu: {
        label: t('workTimeActionsOf', {
          date: t('viewDate', { date: entry.workDate }),
          duration: formatDuration(t, entry.minutes),
        }),
        items: (
          <>
            <MenuItem
              icon="Pencil"
              onSelect={() => {
                openDialog({ entry })
              }}
            >
              {t('workTimeEdit')}
            </MenuItem>
            <MenuItem
              tone="destructive"
              onSelect={() => {
                askVoid(entry)
              }}
            >
              {t('workTimeVoid')}
            </MenuItem>
          </>
        ),
      },
    }),
  }))

  const showTopAdd = !readOnly && items.length > 0
  const totalFailed = teamSummary && summary.state === 'failed'
  const showHeader =
    myTotal !== undefined ||
    teamTotal !== undefined ||
    totalFailed ||
    showTopAdd

  return (
    <Stack className="gap-4">
      {showHeader && (
        <Inline className="items-center justify-between gap-2">
          <Inline className="items-center gap-2">
            {myTotal !== undefined && (
              <Tag hue="gray">
                {t('workTimeMyTotal', {
                  duration: formatDuration(t, myTotal),
                })}
              </Tag>
            )}
            {teamTotal !== undefined && (
              <Tag hue="gray">
                {t('workTimeTeamTotal', {
                  duration: formatDuration(t, teamTotal),
                })}
              </Tag>
            )}
            {totalFailed && (
              <>
                <ErrorMessage>{t('workTimeTotalFailed')}</ErrorMessage>
                <Button size="sm" variant="ghost" onClick={summary.onRetry}>
                  {t('drawerRetry')}
                </Button>
              </>
            )}
          </Inline>
          {showTopAdd && (
            <Button
              icon="Plus"
              variant="primary"
              size="sm"
              focusRequest={addFocus}
              onClick={({ currentTarget }) => {
                openDialog({
                  returnFocus: { current: currentTarget },
                })
              }}
            >
              {t('workTimeLog')}
            </Button>
          )}
        </Inline>
      )}
      <ActionList
        label={t('workTimeList')}
        rows={rows}
        footer={<MoreButton more={pages.more} />}
        empty={
          <EmptyState
            icon="Clock"
            title={t('workTimeEmpty')}
            description={t('workTimeEmptyDetail')}
            action={
              readOnly
                ? undefined
                : {
                    label: t('workTimeLog'),
                    onClick: ({ currentTarget }) => {
                      openDialog({
                        fromEmpty: true,
                        returnFocus: { current: currentTarget },
                      })
                    },
                  }
            }
          />
        }
      />
      {dialog && (
        <WorkTimeDialog
          key={dialog.number}
          entry={dialog.entry}
          open={dialog.open}
          returnFocus={dialog.returnFocus}
          newKey={api.newKey}
          onCreate={create}
          onUpdate={update}
          onSaved={() => {
            setDialog((current) => current && { ...current, saved: true })
          }}
          onRefused={(refusal) => {
            setDialog(
              (current) =>
                current && { ...current, outdated: isOutdated(refusal) },
            )
          }}
          onClose={() => {
            setDialog((current) => current && { ...current, open: false })
          }}
          onClosed={() => {
            // The empty-state button unmounts once the first entry is logged.
            if (dialog.fromEmpty === true && dialog.saved === true)
              setAddFocus({})
            // Not earlier: the tab can go, and with it what the person wrote.
            if (dialog.outdated === true) void refreshAll()
            setDialog(undefined)
          }}
        />
      )}
      {voiding && (
        <ConfirmDialog
          tone="destructive"
          open={answered === undefined}
          onOpenChange={() => {
            setAnswered('no')
          }}
          title={t('workTimeVoidTitle')}
          description={t('workTimeVoidDetail')}
          confirmLabel={t('workTimeVoid')}
          cancelLabel={t('stepCancel')}
          onConfirm={() => {
            setAnswered('yes')
          }}
          onClosed={() => {
            setVoiding(undefined)
            if (answered === 'yes') voidEntry(voiding)
          }}
        />
      )}
    </Stack>
  )
}
