import { defer, useDeferred } from '@aster/platform'
import { Suspense, type ReactNode } from 'react'
import { Waiting } from './failure'

// Most people only read a board. The form of a chart brings the filters, the dates and the pickers.
async function loadEditor() {
  return (await import('./edit')).EditChart
}
const editor = defer(loadEditor)

export function EditorPart({
  children,
}: {
  children: (part: Awaited<ReturnType<typeof loadEditor>>) => ReactNode
}) {
  const answer = useDeferred(editor)
  return answer.state === 'ready' ? (
    <Suspense fallback={<Waiting />}>{children(answer.value)}</Suspense>
  ) : (
    <Waiting retry={answer.state === 'failed' ? answer.onRetry : undefined} />
  )
}
