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

type ReviewProps = {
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

export function Review(props: ReviewProps) {
  const [revision, recheck] = useState(0)
  return (
    <ReviewStep
      key={revision}
      props={props}
      retry={() => {
        recheck(revision + 1)
      }}
    />
  )
}

function ReviewStep({
  props,
  retry,
}: {
  props: ReviewProps
  retry: () => void
}) {
  const { context, input, summary, current, back } = props
  const t = useMessages()
  const { plan, error, loading } = usePlan(props)
  const { apply, saving, reason } = useCommit(context)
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
    reloading ||
    (reason !== undefined && (reason !== 'failed' || plan.job !== undefined))
  const pending = saving
    ? t('bulkSaving')
    : reloading
      ? t('bulkChecking')
      : undefined
  const again = denied || problem !== undefined
  const update = useEffectEvent(() => {
    refresh(input.items.map((item) => item.id))
  })
  useEffect(() => {
    if (again) update()
  }, [again])
  function check() {
    if (back) {
      back(again)
      return
    }
    setReloading(true)
    void context.reload().then((ok) => {
      setReloading(false)
      setFailed(!ok)
      if (ok) retry()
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
            <Button disabled={saving || reloading} onClick={check}>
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
        {summary}
        {loading || reloading ? (
          <FormSkeleton label={t('bulkChecking')} />
        ) : (
          <>
            {plan && (
              <Description>
                {t(
                  plan.job
                    ? 'bulkBackground'
                    : input.action === 'node'
                      ? 'bulkAdmission'
                      : 'bulkAtomic',
                )}
              </Description>
            )}
            <ReviewList
              context={context}
              plan={plan}
              input={input}
              current={current}
            />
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
