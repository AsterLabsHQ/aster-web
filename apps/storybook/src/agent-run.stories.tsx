import { useMessages } from '@aster/i18n/stories'
import {
  AgentLog,
  AgentPlan,
  AgentQuestion,
  AgentRunPanel,
  boardHold,
  Button,
  ConfirmDialog,
  Inline,
  Menu,
  MenuItem,
  Scope,
  Stack,
  type AgentLogProps,
  type AgentPlanProps,
  type AgentRunState,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useRef, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

type Entry = AgentLogProps['entries'][number]
type Step = AgentPlanProps['steps'][number]
type Request = 'pause' | 'resume' | 'cancel' | 'answer' | 'restart'
const states = [
  'queued',
  'starting',
  'running',
  'waiting',
  'paused',
  'completed',
  'failed',
  'cancelled',
] as const
const events = [
  'queued',
  'starting',
  'running',
  'running',
  'waiting',
  'running',
  'completed',
] as const

function RunLog({
  history,
  stream,
}: {
  history: readonly Pick<Entry, 'kind' | 'text'>[]
  stream: number
}) {
  const t = useMessages()
  const [open, setOpen] = useState(stream > 0)
  const [start, setStart] = useState(21)
  const kinds = {
    state: t('runState'),
    tool: t('runTool'),
    progress: t('runProgress'),
    error: t('runError'),
    question: t('runQuestionKind'),
    answer: t('runAnswerKind'),
  }
  function entry(n: number, kind: Entry['kind'], text: string): Entry {
    return {
      id: String(n),
      time: t('runTime', {
        minutes: String(Math.floor(n / 60) % 60).padStart(2, '0'),
        seconds: String(n % 60).padStart(2, '0'),
      }),
      kind,
      kindText: kinds[kind],
      text,
    }
  }
  function issue(id: number) {
    if (id === 25)
      return entry(id, 'tool', t('runRaw', { data: 'x'.repeat(8000) }))
    if (id === 26) return entry(id, 'progress', '')
    if (id === 219) return entry(id, 'error', t('runMissing', { id }))
    if (id % 20 === 18) return entry(id, 'progress', t('runDetails', { id }))
    return id % 2 === 0
      ? entry(id, 'progress', t('runFound', { id }))
      : entry(id, 'tool', t('runRead', { id }))
  }
  return (
    <AgentLog
      label={t('runLog')}
      open={open}
      onOpenChange={setOpen}
      entries={
        stream > 0
          ? Array.from({ length: stream - start + 1 }, (_, i) =>
              issue(start + i),
            )
          : history.map(({ kind, text }, i) => entry(i, kind, text))
      }
      earlier={
        stream > 0 && start > 1
          ? {
              label: t('runEarlier'),
              onSelect: () => {
                setStart(1)
              },
            }
          : undefined
      }
      latestLabel={t('runLatest')}
      expandLabel={t('runExpand')}
      collapseLabel={t('runCollapse')}
      emptyText={t('runEmpty')}
    />
  )
}

function Run({
  initial = 'queued',
  demo,
}: {
  initial?: AgentRunState
  demo: 'live' | 'states' | 'log' | 'long'
}) {
  const t = useMessages()
  const [event, advance] = useState(
    initial === 'queued'
      ? 0
      : initial === 'starting'
        ? 1
        : initial === 'waiting'
          ? 4
          : initial === 'completed'
            ? 6
            : 3,
  )
  const [paused, pause] = useState(initial === 'paused')
  const [cancelled, cancel] = useState(initial === 'cancelled')
  const [failed, fail] = useState(initial === 'failed')
  const [pending, send] = useState<Request>()
  const [requests, count] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [draft, edit] = useState('')
  const [refused, refuse] = useState(false)
  const [stream, append] = useState(demo === 'log' ? 220 : 0)
  const active = events[event]
  if (!active) throw Error('UNKNOWN_RUN_EVENT')
  const state: AgentRunState = cancelled
    ? 'cancelled'
    : failed
      ? 'failed'
      : paused
        ? 'paused'
        : active
  const menuTrigger = useRef(null)
  const live = demo === 'live'
  const labels = {
    queued: t('runQueued'),
    starting: t('runStarting'),
    running: t('runRunning'),
    waiting: live ? t('runWaiting') : t('runWaitingFor'),
    paused: t('runPaused'),
    completed: t('flowCompleted'),
    failed: t('runFailed'),
    cancelled: t('runCancelled'),
  }
  const busy = pending !== undefined
  function request(command: Request) {
    count((n) => n + 1)
    send(command)
  }
  useEffect(() => {
    if (!pending) return
    return boardHold(() => {
      send(undefined)
      switch (pending) {
        case 'answer':
          if (refused) advance(5)
          else refuse(true)
          break
        case 'pause':
          pause(true)
          break
        case 'resume':
          pause(false)
          break
        case 'cancel':
          cancel(true)
          break
        case 'restart':
          advance(0)
          pause(false)
          cancel(false)
          fail(false)
          refuse(false)
          edit('')
          break
      }
    })
  }, [pending, refused])
  const long = demo === 'long'
  const steps = long
    ? Array.from({ length: 14 }, (_, i) => t('runBatch', { id: 121 + i }))
    : [t('runCheck'), t('runDraft'), t('runPublish')]
  const current = long ? 10 : event === 2 ? 1 : event >= 5 ? 3 : 2
  const stepLabels = {
    pending: t('flowPending'),
    completed: t('flowCompleted'),
    failed: t('runFailed'),
    skipped: t('flowSkipped'),
    active: paused
      ? labels.paused
      : state === 'waiting'
        ? labels.waiting
        : labels.running,
  }
  function step(text: string, index: number): Step {
    const status =
      state === 'completed' || index + 1 < current
        ? 'completed'
        : cancelled
          ? 'skipped'
          : index + 1 > current
            ? failed
              ? 'skipped'
              : 'pending'
            : failed
              ? 'failed'
              : 'active'
    return {
      id: String(index),
      text,
      state: status,
      stateText: stepLabels[status],
    }
  }
  const history: Pick<Entry, 'kind' | 'text'>[] = []
  if (event >= 2) history.push({ kind: 'state', text: labels.starting })
  if (event >= 2)
    history.push({ kind: 'tool', text: t('runRead', { id: 121 }) })
  if (event >= 3) history.push({ kind: 'progress', text: t('runDraft') })
  if (event >= 4) history.push({ kind: 'question', text: t('runQuestion') })
  if (event >= 5 && draft) history.push({ kind: 'answer', text: draft })
  if (event > 0 || cancelled)
    history.push({ kind: failed ? 'error' : 'state', text: labels[state] })
  const restart = cancelled || failed
  const action: Request = restart ? 'restart' : paused ? 'resume' : 'pause'
  const actions = {
    restart: t('runAgain'),
    resume: t('runResume'),
    pause: t('runPause'),
  }
  const sending = {
    restart: labels.starting,
    pause: t('runPausing'),
    resume: t('runResuming'),
  }

  const canCancel = !restart && state !== 'completed'
  return (
    <>
      <AgentRunPanel
        agent={
          demo === 'states'
            ? t('runExample', { version: states.indexOf(initial) + 1 })
            : t('gridAgent')
        }
        origin={t('runOrigin', { count: 3 })}
        state={state}
        stateText={labels[state]}
        progress={
          event >= 2 && !cancelled
            ? t('runStep', { count: current, total: steps.length })
            : undefined
        }
        action={
          state === 'completed' || state === 'queued'
            ? undefined
            : {
                label: actions[action],
                onSelect: () => {
                  request(action)
                },
                ...(pending === action
                  ? { pending: sending[action] }
                  : busy
                    ? { unavailable: t('runBusy') }
                    : failed
                      ? { unavailable: t('runPermission') }
                      : {}),
              }
        }
        menu={
          canCancel && (
            <Menu
              triggerRef={menuTrigger}
              label={t('runActions')}
              trigger={{
                iconOnly: true,
                icon: 'Ellipsis',
                label: t('runActions'),
                disabled: busy && pending !== 'cancel',
              }}
            >
              <MenuItem
                disabled={busy}
                tone="destructive"
                onSelect={() => {
                  setConfirm(true)
                }}
              >
                {t('runCancel')}
              </MenuItem>
            </Menu>
          )
        }
        question={
          state === 'waiting' &&
          (live ? (
            <AgentQuestion
              label={t('runAsk')}
              text={t('runQuestion')}
              answer={{
                label: t('runAnswer'),
                hint: t('runHint'),
                value: draft,
                onValueChange: edit,
                submitLabel: t('runSend'),
                onSubmit: () => {
                  request('answer')
                },
                ...(busy
                  ? {
                      pending:
                        pending === 'answer' ? t('runSending') : t('runBusy'),
                    }
                  : {}),
                ...(refused && !busy ? { error: t('runRefused') } : {}),
              }}
            />
          ) : (
            <AgentQuestion
              label={t('runQuestionFrom')}
              text={t('runQuestion')}
              note={t('runNote')}
            />
          ))
        }
        plan={
          event >= 2 &&
          demo !== 'log' && (
            <AgentPlan
              label={t('runPlan')}
              steps={steps.map(step)}
              activity={
                state === 'waiting' || state === 'paused' ? state : 'working'
              }
              folded={(count) => t('runFolded', { count })}
            />
          )
        }
        outcome={
          failed
            ? { tone: 'destructive', text: t('runFailure') }
            : state === 'completed'
              ? { tone: 'neutral', text: t('runResult') }
              : cancelled
                ? { tone: 'neutral', text: t('runChanges') }
                : undefined
        }
        log={<RunLog history={history} stream={stream} />}
      />
      <ConfirmDialog
        tone="destructive"
        returnFocus={menuTrigger}
        open={confirm}
        onOpenChange={setConfirm}
        title={t('runConfirm')}
        description={t('runChanges')}
        cancelLabel={t('runKeep')}
        confirmLabel={t('runCancel')}
        onConfirm={() => {
          setConfirm(false)
          request('cancel')
        }}
      />
      {(live || demo === 'log') && (
        <Inline className="items-center gap-2">
          <Button
            size="sm"
            disabled={busy || paused || cancelled || state === 'waiting'}
            onClick={() => {
              if (demo === 'log') append((n) => n + 1)
              else if (state === 'completed') request('restart')
              else advance(event + 1)
            }}
          >
            {state === 'completed' ? t('runAgain') : t('runNext')}
          </Button>
          {requests > 0 && (
            <span>{t('flowRequests', { count: requests })}</span>
          )}
        </Inline>
      )}
    </>
  )
}

const meta = {
  title: 'UI/Agent run',
  parameters: { layout: 'fullscreen' },
  args: formArgs,
  decorators: [
    (Story, { args }) => (
      <StoryLocale key={args.locale} locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <Stack className="gap-3">
            <Story />
          </Stack>
        </Scope>
      </StoryLocale>
    ),
  ],
} satisfies Meta<FormArgs>
export default meta
type Story = StoryObj<FormArgs>

function Question() {
  const t = useMessages()
  const [answered, setAnswered] = useState(false)
  const [value, onValueChange] = useState('')
  return answered ? null : (
    <AgentQuestion
      label={t('runAsk')}
      text={t('runQuestion')}
      answer={{
        label: t('runAnswer'),
        hint: t('runHint'),
        value,
        onValueChange,
        submitLabel: t('runSend'),
        onSubmit: () => {
          setAnswered(true)
        },
      }}
    />
  )
}

function History() {
  const t = useMessages()
  const [open, setOpen] = useState(true)
  const [more, setMore] = useState(true)
  function entry(id: number): Entry {
    return {
      id: String(id),
      time: t('runTime', {
        minutes: String(Math.floor(id / 60) % 60).padStart(2, '0'),
        seconds: String(id % 60).padStart(2, '0'),
      }),
      kind: 'progress',
      kindText: t('runProgress'),
      text: t('runFound', { id }),
    }
  }
  const [entries, setEntries] = useState(() =>
    Array.from({ length: 30 }, (_, i) => entry(i + 20)),
  )
  const loaded = entries[0]?.id === '10'
  return (
    <>
      <AgentLog
        label={t('runLog')}
        open={open}
        onOpenChange={setOpen}
        entries={entries}
        earlier={
          more
            ? {
                label: t('runEarlier'),
                unavailable: loaded ? t('runBusy') : undefined,
                onSelect: () => {
                  setEntries([
                    ...Array.from({ length: 10 }, (_, i) => entry(i + 10)),
                    ...entries,
                  ])
                },
              }
            : undefined
        }
        latestLabel={t('runLatest')}
        expandLabel={t('runExpand')}
        collapseLabel={t('runCollapse')}
        emptyText={t('runEmpty')}
      />
      <Inline className="gap-2">
        <Button
          disabled={!loaded}
          onClick={() => {
            if (more) setMore(false)
            else setEntries([...entries, entry(entries.length + 10)])
          }}
        >
          {t('runNext')}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setEntries((current) => {
              const last = current.at(-1)
              if (!last) return current
              return [
                ...current.slice(0, -1),
                { ...last, text: last.text + '\n' + t('runGrowLine') },
              ]
            })
          }}
        >
          {t('runGrowLast')}
        </Button>
      </Inline>
    </>
  )
}

function Updates() {
  const t = useMessages()
  return (
    <AgentRunPanel
      agent={t('gridAgent')}
      origin={t('runOrigin', { count: 3 })}
      state="waiting"
      stateText={t('runWaiting')}
      question={<Question />}
      log={<History />}
    />
  )
}

export const UpdatesFromChildren: Story = {
  render: () => <Updates />,
}

export const Live: Story = {
  render: () => <Run demo="live" />,
  play: async ({ canvas, userEvent }) => {
    const press = (name: RegExp) =>
      userEvent.click(canvas.getByRole('button', { name }))
    for (let i = 0; i < 4; i++) await press(/Next event|下一事件/)
    const answer = canvas.getByRole('textbox')
    await userEvent.type(answer, 'WEB-20')
    await press(/Send answer|发送回复/)
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      /Try again|请重试/,
    )
    await expect(answer).toHaveValue('WEB-20')
    await press(/Send answer|发送回复/)
    await waitFor(async () => {
      await expect(canvas.getByRole('heading')).toHaveFocus()
    })
    await press(/Next event|下一事件/)
    await expect(
      canvas.getByText(/Published the release notes|发布说明已发到项目公告/),
    ).toBeVisible()
    await press(/Run again|重新运行/)
    await expect(await canvas.findByText(/Queued|排队中/)).toBeVisible()
  },
}
export const States: Story = {
  render: () => (
    <>
      {states.map((state) => (
        <Run key={state} demo="states" initial={state} />
      ))}
    </>
  ),
  play: async ({ canvas, userEvent }) => {
    const cards = canvas.getAllByRole('region', {
      name: /Release agent|发布助手/,
    })
    await expect(cards).toHaveLength(8)
    const [first] = cards
    if (!first) throw Error('MISSING_QUEUED_RUN')
    const queued = within(first)
    await userEvent.click(
      queued.getByRole('button', { name: /More actions|更多操作/ }),
    )
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: /Cancel run|取消运行/ }),
    )
    const dialog = await canvas.findByRole('alertdialog')
    await expect(dialog).toHaveAccessibleDescription(/will be kept|会保留/)
    await userEvent.click(
      within(dialog).getByRole('button', { name: /Cancel run|取消运行/ }),
    )
    await expect(await queued.findByText(/Cancelled|已取消/)).toBeVisible()
    await userEvent.click(
      queued.getByRole('button', { name: /Run again|重新运行/ }),
    )
    await expect(await queued.findByText(/Queued|排队中/)).toBeVisible()
  },
}
export const LongPlan: Story = {
  render: () => <Run initial="running" demo="long" />,
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', {
      name: /8 completed steps|已完成 8 步/,
    })
    await userEvent.click(toggle)
    await expect(canvas.getAllByRole('listitem')).toHaveLength(14)
    await userEvent.click(toggle)
    await expect(canvas.getAllByRole('listitem')).toHaveLength(6)
  },
}
export const Log: Story = {
  render: () => <Run initial="running" demo="log" />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: /Load earlier|加载更早的日志/ }),
    )
    await expect(canvas.getByText(/WEB-1"/)).toBeInTheDocument()
    await userEvent.click(
      canvas.getByRole('button', { name: /Next event|下一事件/ }),
    )
    await expect(canvas.getByText(/WEB-221/)).toBeInTheDocument()
    await userEvent.click(
      canvas.getByRole('button', { name: /^Log$|运行日志/ }),
    )
    await expect(canvas.queryByText(/WEB-221/)).toBeNull()
    await userEvent.click(
      canvas.getByRole('button', { name: /^Log$|运行日志/ }),
    )
    await expect(canvas.getByText(/WEB-221/)).toBeVisible()
  },
}
