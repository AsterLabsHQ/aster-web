import { useMessages } from '@aster/i18n/bulk'
import { Description } from '@aster/ui'
import { useState } from 'react'
import type { ActiveList, CommandContext } from './context'
import { Steps, useEditor } from './editor'
import { QuickReview } from './quick-review'
import { actionNames } from './workflow/choice'
import { WorkflowFields, type WorkflowProps } from './workflow/fields'
import { finishTogether } from './workflow/finish'
import { useWorkflowGroups } from './workflow/read'

type Props = { readonly context: CommandContext }

export function MarkDone({ context }: Props) {
  if (context.mode !== 'done') return null
  return (
    <Workflow
      context={context}
      list={context.list}
      mode={context.mode}
      prepare={finishTogether}
    />
  )
}

export default function WorkflowDialog({ context }: Props) {
  if (
    !('list' in context) ||
    context.mode === 'mine' ||
    context.mode === 'update'
  )
    return null
  return <Workflow context={context} list={context.list} mode={context.mode} />
}

function Workflow({
  context,
  list,
  mode,
  prepare,
}: Props & {
  readonly list: ActiveList
  readonly mode: WorkflowProps['mode']
  readonly prepare?: typeof finishTogether
}) {
  const t = useMessages()
  const editor = useEditor(context)
  const { title, projectId, configRevision, open, onClose } = context
  const { rows, api, schema, type, page, members } = list
  const answer = useWorkflowGroups({ ...list, projectId, configRevision, mode })
  // A retry in the dialog must never go back to automatic submission.
  const [decision, decide] = useState<ReturnType<
    typeof finishTogether
  > | null>()
  if (prepare && context.quick?.automatic === true) {
    if (decision === undefined) {
      if (answer.state === 'loading') return null
      const next =
        answer.state === 'ready' && !answer.value.changed
          ? prepare(answer.value.groups, type, configRevision)
          : undefined
      decide(next ?? null)
      return null
    }
    if (decision)
      return (
        <QuickReview
          context={context}
          input={decision.input}
          current={actionNames(decision.plan, false, t)}
          forceReview={decision.forceReview}
          summary={
            decision.forceReview && (
              <Description>{t('bulkFlowArchive')}</Description>
            )
          }
        />
      )
  }
  return (
    <Steps context={context}>
      <WorkflowFields
        answer={answer}
        mode={mode}
        title={title}
        projectId={projectId}
        configRevision={configRevision}
        open={open}
        onClose={onClose}
        rows={rows}
        api={api}
        schema={schema}
        type={type}
        page={page}
        members={members}
        onReview={(input, details) => {
          editor.onReview(input, undefined, details)
        }}
        disabled={editor.loading}
        review={editor.review}
        error={editor.error}
        reload={editor.reload}
      />
    </Steps>
  )
}
