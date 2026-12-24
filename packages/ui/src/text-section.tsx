import { Button as BaseButton } from '@base-ui/react/button'
import { useId, type ReactNode } from 'react'
import { SectionTitle } from './block'
import { DeliveryProblem, type Delivery } from './delivery'
import { useEditFocus } from './edit-focus'
import { IconButtonControl } from './icon-button'
import { Spinner } from './spinner'

export type TextSectionProps = {
  readonly title: string
  // What an empty section says.
  readonly emptyText: string
  readonly edit?:
    { readonly label: string; readonly onEdit: () => void } | undefined
  // Stands in place of the text while a person writes.
  readonly editor?: ReactNode
  readonly delivery?: Delivery | undefined
  // The formatted text. Without it the section is empty.
  readonly children?: ReactNode
}

// A longer text of an item, over the whole width. Its button is always there on a
// touch screen, and with the pointer or the focus elsewhere.
export function TextSection({
  title,
  emptyText,
  edit,
  editor,
  delivery,
  children,
}: TextSectionProps) {
  const id = useId()
  const editing = editor !== undefined
  const sending = delivery?.state === 'sending' ? delivery.text : undefined
  const empty = children === undefined
  const { action, focused, enter, leave, pressKey, press } = useEditFocus(
    editing,
    delivery?.state === 'failed',
    empty ? 'empty' : 'text',
  )
  const open = editing ? undefined : edit
  // The button keeps the focus, but a text on its way has to arrive first.
  function begin() {
    if (sending === undefined) edit?.onEdit()
  }
  return (
    <section aria-labelledby={id}>
      <div
        className="group grid gap-2"
        data-active={focused ? '' : undefined}
        onFocus={enter}
        onBlur={leave}
        onKeyDownCapture={pressKey}
        onPointerDownCapture={press}
      >
        <div className="flex min-h-control-sm items-center gap-2">
          <SectionTitle id={id} level={3}>
            {title}
          </SectionTitle>
          {open && !empty && (
            <div className="shrink-0 group-hover:opacity-100 group-data-active:opacity-100 motion-safe:transition-opacity motion-safe:duration-fast can-hover:opacity-0">
              <IconButtonControl
                attach={action}
                action={{
                  icon: 'Pencil',
                  label: open.label,
                  onClick: begin,
                }}
              />
            </div>
          )}
          {sending !== undefined && (
            <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <Spinner size="sm" label={sending} />
              <span aria-hidden="true">{sending}</span>
            </span>
          )}
        </div>
        {editor ??
          (!empty ? (
            <div className="min-w-0 text-body-lg wrap-anywhere">{children}</div>
          ) : open ? (
            <BaseButton
              ref={action}
              type="button"
              onClick={begin}
              className="flex min-h-control-md w-full cursor-pointer items-center rounded-sm border border-transparent bg-sunken px-3 text-left text-body text-placeholder hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
            >
              <span className="sr-only">{open.label}</span>
              {emptyText}
            </BaseButton>
          ) : (
            <p className="text-body text-placeholder">{emptyText}</p>
          ))}
        {delivery?.state === 'failed' && (
          <DeliveryProblem delivery={delivery} />
        )}
      </div>
    </section>
  )
}
