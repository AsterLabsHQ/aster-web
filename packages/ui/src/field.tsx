import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { ErrorMessage, FieldStatusContext } from './form-control'
import { imeConfirmation, isNativeComposing } from './grid-editor'
import { IconButtonControl } from './icon-button'
import { Spinner } from './spinner'
import { TooltipPortal } from './tooltip'
import { useMeasurements, useWidth } from './use-width'

export type FieldListProps = { columns?: 1 | 2; children: ReactNode }

export type FieldProps = {
  label: string
  required?: string
  emptyText: string
  status?:
    | { readonly kind: 'saving'; readonly label: string }
    | { readonly kind: 'error'; readonly text: string }
    | undefined
  edit?:
    | {
        readonly label: string
        readonly editing: boolean
        readonly onEditingChange: (editing: boolean) => void
        readonly editor: ReactNode
        readonly via?: 'value' | 'button'
      }
    | undefined
  // Gets the focus when the field can no longer be edited.
  target?: RefObject<HTMLElement | null> | undefined
} & (
  | { multiline: true; children: string }
  | { multiline?: never; children?: ReactNode }
)

export function FieldList({ columns = 1, children }: FieldListProps) {
  return (
    <div data-field-list="">
      <dl data-columns={columns} className="grid gap-2">
        {children}
      </dl>
    </div>
  )
}

const valueBox = cva(
  'flex min-h-control-md w-full min-w-0 rounded-sm border border-transparent px-3 text-left',
  {
    variants: {
      interactive: {
        true: 'cursor-pointer hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast',
      },
      multiline: {
        true: 'items-start py-2 text-body-lg wrap-anywhere whitespace-pre-wrap',
        false: 'items-center text-body',
      },
    },
  },
)

export function Field({
  label,
  required,
  emptyText,
  children,
  multiline: multipleLines,
  status,
  edit,
  target,
}: FieldProps) {
  const action = useRef<HTMLButtonElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  const [byKeyboard, setByKeyboard] = useState(false)
  const valueId = useId()
  const requiredId = useId()
  const statusId = useId()
  const editing = edit?.editing === true
  const locked = edit === undefined
  const error = status?.kind === 'error' ? status.text : undefined
  const invalid = error !== undefined
  const separate = edit?.via === 'button'
  const interactive = edit !== undefined && !separate
  const multiline = multipleLines === true
  const empty =
    children === null ||
    children === undefined ||
    (multiline && children === '')
  const text = !multiline && typeof children === 'string' ? children : undefined
  const { widths, report } = useMeasurements<0 | 1>()
  const frame = useWidth(0, report)
  const probe = useWidth(1, report)
  const available = widths.get(0)
  const natural = widths.get(1)
  const clipped =
    text !== undefined &&
    available !== undefined &&
    natural !== undefined &&
    natural > available
  const description =
    [required !== undefined && requiredId, status && statusId]
      .filter(Boolean)
      .join(' ') || undefined
  const actionDescription =
    description !== undefined ? valueId + ' ' + description : valueId

  const restore = useEffectEvent(() => {
    // Firefox shows no outline after a script moves the focus, unless it is asked to.
    if (focused)
      action.current?.focus({ preventScroll: true, focusVisible: byKeyboard })
  })
  useLayoutEffect(() => {
    if (!editing) {
      restore()
    } else if (editor.current) {
      editor.current
        .querySelector<HTMLElement>(
          'input:not([type="hidden"]):enabled, textarea:enabled, button:enabled',
        )
        ?.focus({ preventScroll: true })
    }
  }, [editing])

  const retreat = useEffectEvent(() => {
    const node = target?.current
    // A link in the value is still there and keeps the focus.
    if (focused && node && !node.matches(':focus-within'))
      node.focus({ preventScroll: true, focusVisible: byKeyboard })
  })
  useLayoutEffect(() => {
    if (locked) retreat()
  }, [locked])

  // A field that is still saving waits for its answer.
  function begin() {
    if (status?.kind !== 'saving') edit?.onEditingChange(true)
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      isNativeComposing(event) ||
      imeConfirmation(event)
    )
      return
    event.preventDefault()
    event.stopPropagation()
    edit?.onEditingChange(false)
  }
  function keyboard() {
    setByKeyboard(true)
  }
  function pointer() {
    setByKeyboard(false)
  }
  function focus() {
    setFocused(true)
  }
  function blur() {
    setFocused(false)
  }

  const value = (
    <span
      id={valueId}
      ref={text === undefined ? undefined : frame}
      className={multiline ? 'w-full min-w-0' : 'relative min-w-0 truncate'}
    >
      {empty ? <span className="text-placeholder">{emptyText}</span> : children}
      {multiline && '\n'}
      {text !== undefined && (
        <span
          aria-hidden="true"
          ref={probe}
          className="invisible absolute inset-0 w-max"
        >
          {text}
        </span>
      )}
    </span>
  )
  const content = (
    <>
      <div className="flex min-h-control-md items-start gap-2">
        <div className="grid min-w-0 grow">
          {editing ? (
            <div
              ref={editor}
              role="presentation"
              onKeyDown={key}
              className="min-w-0"
            >
              <FieldStatusContext.Provider value={{ invalid, description }}>
                {edit.editor}
              </FieldStatusContext.Provider>
            </div>
          ) : interactive ? (
            <BaseTooltip.Root disabled={!clipped}>
              <BaseTooltip.Trigger
                ref={action}
                type="button"
                aria-describedby={description}
                aria-invalid={invalid}
                closeOnClick
                onClick={begin}
                className={valueBox({ interactive, multiline })}
              >
                <span className="sr-only">{edit.label}</span>
                {value}
              </BaseTooltip.Trigger>
              {clipped && <TooltipPortal content={text} />}
            </BaseTooltip.Root>
          ) : text !== undefined ? (
            <BaseTooltip.Root disabled={!clipped}>
              <BaseTooltip.Trigger
                render={<span />}
                tabIndex={clipped ? 0 : -1}
                aria-describedby={clipped ? description : undefined}
                aria-invalid={clipped ? invalid : undefined}
                closeOnClick={false}
                className={valueBox({ multiline })}
              >
                {value}
              </BaseTooltip.Trigger>
              {clipped && <TooltipPortal content={text} />}
            </BaseTooltip.Root>
          ) : (
            <div className={valueBox({ multiline })}>{value}</div>
          )}
        </div>
        {separate && (
          <div className="flex size-control-md shrink-0 items-center justify-center group-hover:opacity-100 group-data-active:opacity-100 motion-safe:transition-opacity motion-safe:duration-fast can-hover:opacity-0">
            {!editing && (
              <IconButtonControl
                attach={action}
                action={{ icon: 'Pencil', label: edit.label, onClick: begin }}
                invalid={invalid}
                description={actionDescription}
              />
            )}
          </div>
        )}
        <div className="flex h-control-md w-4 shrink-0 items-center text-muted-foreground">
          {status?.kind === 'saving' && (
            <span id={statusId} className="inline-flex">
              <Spinner label={status.label} />
            </span>
          )}
        </div>
      </div>
      {invalid && (
        <div className="border-x border-transparent px-3">
          <ErrorMessage id={statusId}>{error}</ErrorMessage>
        </div>
      )}
    </>
  )
  return (
    <div
      className="group flex min-w-0 items-start"
      data-active={focused ? '' : undefined}
      onFocus={focus}
      onBlur={blur}
      onKeyDownCapture={keyboard}
      onPointerDownCapture={pointer}
    >
      <dt
        className={
          multiline
            ? 'w-field-label shrink-0 py-2.5 text-body wrap-anywhere text-muted-foreground'
            : 'w-field-label shrink-0 py-1.5 text-body wrap-anywhere text-muted-foreground'
        }
      >
        {label}
        {required !== undefined && (
          <>
            <span
              aria-hidden="true"
              data-required-mark=""
              className="ml-1 text-destructive-text"
            />
            <span id={requiredId} className="sr-only">
              {required}
            </span>
          </>
        )}
      </dt>
      {locked ? (
        <dd
          ref={target}
          tabIndex={-1}
          className="min-w-0 grow"
          aria-describedby={clipped ? undefined : description}
          aria-invalid={clipped ? undefined : invalid}
        >
          {content}
        </dd>
      ) : (
        <dd ref={target} className="min-w-0 grow">
          {content}
        </dd>
      )}
    </div>
  )
}
