import { useMessages, type Message } from '@aster/i18n/bulk'
import { useAnswer } from '@aster/platform'
import {
  Button,
  ConfirmDialog,
  Description,
  FormDialogStep,
  FormSkeleton,
} from '@aster/ui'
import {
  useId,
  useState,
  useEffect,
  useEffectEvent,
  type ReactNode,
} from 'react'
import type { BatchInput, BatchPreview } from './api'
import type { CommandContext } from './context'
import { background, changesIn, limits } from './model'
import { reasonMessage } from './reason'
import { useRefreshBatch } from './refresh'
import { ReviewList } from './review-list'
import { useCommit, type ReviewPlan } from './use-commit'

export type ReviewProps = {
  context: CommandContext
  input: BatchInput
  back?: (reload: boolean) => void
  summary?: ReactNode
  current?: ReadonlyMap<string, string> | undefined
}

function usePlan({ context, input }: ReviewProps): {
  plan?: ReviewPlan
  error?: Message
  loading?: true
} {
  const id = useId()
  const { projectId, api } = context
  const limit = limits(input)
  const answer = useAnswer<BatchPreview | string | null>({
    kind: 'preview',
    name: ['bulk-preview', projectId, id],
    staleTime: Infinity,
    read: (signal) =>
      limit === undefined
        ? api.bulk.preview(projectId, input, signal)
        : Promise.resolve(null),
    select: (value) => value,
  })
  if (limit === 'background') {
    const job = background(input)
    return job ? { plan: { job } } : { error: 'bulkDifferent' as const }
  }
  if (limit) return { error: limit }
  if (answer.state === 'loading') return { loading: true }
  if (answer.state === 'failed') return { error: 'bulkConnection' as const }
  const value = answer.value
  if (typeof value === 'string' || !value)
    return { error: reasonMessage(value ?? 'failed') }
  return { plan: { input, preview: value } }
}

export function useReview(props: ReviewProps) {
  const plan = usePlan(props)
  const commit = useCommit(props.context)
  return { ...plan, ...commit }
}

export function Review(props: ReviewProps) {
  const [revision, recheck] = useState(0)
  return (
    <ReadReview
      key={revision}
      props={props}
      retry={() => {
        recheck(revision + 1)
      }}
    />
  )
}

function ReadReview({
  props,
  retry,
}: {
  props: ReviewProps
  retry: () => void
}) {
  const state = useReview(props)
  return <ReviewStep props={props} state={state} retry={retry} />
}

export function ReviewStep({
  props,
  retry,
  state,
  refreshed = false,
  reading = false,
}: {
  props: ReviewProps
  state: ReturnType<typeof useReview>
  retry?: () => void
  refreshed?: boolean
  reading?: boolean
}) {
  const { context, input, summary, current, back } = props
  const t = useMessages()
  const { plan, error, loading, apply, saving, reason } = state
  const [confirm, ask] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [failed, setFailed] = useState(false)
  const refresh = useRefreshBatch(context.projectId)
  const preview = plan?.preview
  const denied = preview?.canApply === false
  const change = preview ? changesIn(preview).size : input.items.length
  const deletion = input.action === 'delete'
  const uncertain = plan?.job !== undefined && reason === 'failed'
  const problem = uncertain
    ? 'bulkUncertain'
    : reason !== undefined
      ? reasonMessage(reason)
      : error
  const blocked =
    denied ||
    change === 0 ||
    !plan ||
    reading ||
    reloading ||
    (reason !== undefined && (reason !== 'failed' || plan.job !== undefined))
  const pending = saving
    ? t('bulkSaving')
    : reloading || reading
      ? t('bulkChecking')
      : undefined
  const again = denied || problem !== undefined
  const shownPlan =
    reason !== undefined && reason !== 'failed' ? undefined : plan
  const update = useEffectEvent(() => {
    refresh(input.items.map((item) => item.id))
  })
  useEffect(() => {
    if (again && !refreshed) update()
  }, [again, refreshed])
  function check() {
    if (back) {
      back(again)
      return
    }
    setReloading(true)
    void context.reload().then((ok) => {
      setReloading(false)
      setFailed(!ok)
      if (ok) retry?.()
    })
  }
  function send(accepted: ReviewPlan) {
    ask(false)
    apply(accepted)
  }
  return (
    <>
      <FormDialogStep
        open={context.open}
        title={context.title}
        description={t('bulkCount', { count: context.items.length })}
        pending={pending}
        blocked={blocked || confirm}
        cancelLabel={t('bulkCancel')}
        submitLabel={t(plan?.job ? 'bulkStart' : 'bulkApply')}
        error={
          failed
            ? t('bulkReadFailed')
            : problem
              ? t(problem)
              : denied
                ? t('bulkBlocked')
                : undefined
        }
        beside={
          !uncertain &&
          (back !== undefined || again) && (
            <Button disabled={saving || reading || reloading} onClick={check}>
              {t(back ? 'bulkBack' : 'bulkRetrySelection')}
            </Button>
          )
        }
        onOpenChange={context.onClose}
        onSubmit={() => {
          if (!plan || blocked) return
          if (deletion) ask(true)
          else send(plan)
        }}
      >
        {problem !== 'bulkUnavailable' && (
          <>
            {summary}
            {loading || reloading || reading ? (
              <FormSkeleton label={t('bulkChecking')} />
            ) : (
              <>
                {shownPlan && (
                  <Description>
                    {t(
                      shownPlan.job
                        ? 'bulkBackground'
                        : input.action === 'node'
                          ? 'bulkAdmission'
                          : 'bulkAtomic',
                    )}
                  </Description>
                )}
                <ReviewList
                  context={context}
                  plan={shownPlan}
                  input={input}
                  current={current}
                />
              </>
            )}
          </>
        )}
      </FormDialogStep>
      {confirm && plan && (
        <ConfirmDialog
          open
          title={t('bulkDeleteQuestion', { count: change })}
          description={t('bulkDeleteNote')}
          tone="destructive"
          confirmLabel={t('jobDelete')}
          cancelLabel={t('bulkCancel')}
          onOpenChange={ask}
          onConfirm={() => {
            send(plan)
          }}
        />
      )}
    </>
  )
}
