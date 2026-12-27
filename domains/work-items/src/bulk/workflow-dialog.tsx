import type { CommandContext } from './context'
import { Steps, useEditor } from './editor'
import { WorkflowFields } from './workflow/fields'

export default function WorkflowDialog({
  context,
}: {
  context: CommandContext
}) {
  const editor = useEditor(context)
  if (
    !('list' in context) ||
    context.mode === 'mine' ||
    context.mode === 'update'
  )
    return null
  const { mode, title, projectId, configRevision, open, onClose, list } =
    context
  const { rows, api, schema, type, page, members } = list
  return (
    <Steps context={context}>
      <WorkflowFields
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
