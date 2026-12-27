import type { CommandContext } from './context'
import { Steps } from './editor'
import { reference } from './model'
import { Review } from './review'

export default function LifecycleDialog({
  context,
}: {
  context: CommandContext
}) {
  if ('list' in context) return null
  const input = {
    action: context.mode,
    expectedConfigRevision: context.configRevision,
    items: context.items.map(reference),
  }
  return (
    <Steps context={context}>
      <Review context={context} input={input} />
    </Steps>
  )
}
