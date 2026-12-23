import { CircleAlert } from '@aster/ui/icons'
import { CardAction, type CardActionProps } from './node-card'

// A text on its way to the server, or one that the server did not take.
export type Delivery =
  | { readonly state: 'sending'; readonly text: string }
  | {
      readonly state: 'failed'
      readonly text: string
      readonly actions: readonly Pick<CardActionProps, 'label' | 'onSelect'>[]
    }

export function DeliveryProblem({
  delivery: { text, actions },
}: {
  readonly delivery: Extract<Delivery, { state: 'failed' }>
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption">
      <p
        role="alert"
        className="flex min-w-0 items-start gap-1.5 wrap-anywhere text-destructive-text"
      >
        <span className="mt-0.5 shrink-0">
          <CircleAlert size="sm" />
        </span>
        <span>{text}</span>
      </p>
      {actions.length > 0 && (
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {actions.map((action) => (
            <CardAction key={action.label} variant="ghost" action={action} />
          ))}
        </div>
      )}
    </div>
  )
}
