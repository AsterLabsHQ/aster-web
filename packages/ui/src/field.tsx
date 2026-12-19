import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import {
  isValidElement,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { ErrorMessage, FieldStatusContext } from './form-control'
import { imeConfirmation, isNativeComposing } from './grid-editor'
import { IconButtonControl } from './icon-button'
import { Spinner } from './spinner'
import { Textarea, TextareaMirror, type TextareaProps } from './textarea'

export type FieldListProps = { columns?: 1 | 2; children: ReactNode }

export type FieldProps = {
  label: string
  required?: string
  emptyText: string
  children?: ReactNode
  status?:
    | { readonly kind: 'saving'; readonly label: string }
    | { readonly kind: 'error'; readonly text: string }
  edit?: {
    readonly label: string
    readonly editing: boolean
    readonly onEditingChange: (editing: boolean) => void
    readonly editor: ReactNode
    readonly via?: 'value' | 'button'
  }
}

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
        true: 'col-start-1 row-start-1 max-h-textarea-max items-start overflow-hidden py-2 text-body-lg wrap-anywhere whitespace-pre-wrap',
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
  status,
  edit,
}: FieldProps) {
  const action = useRef<HTMLButtonElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  const valueId = useId()
  const requiredId = useId()
  const statusId = useId()
  const editing = edit?.editing === true
  const error = status?.kind === 'error' ? status.text : undefined
  const invalid = error !== undefined
  const separate = edit?.via === 'button'
  const content = edit?.editor
  const area =
    isValidElement<TextareaProps>(content) && content.type === Textarea
      ? content.props
      : undefined
  const multiline = Boolean(area)
  const description =
    [required !== undefined && requiredId, status && statusId]
      .filter(Boolean)
      .join(' ') || undefined
  const actionDescription =
    description !== undefined ? valueId + ' ' + description : valueId

  const restore = useEffectEvent(() => {
    if (focused) action.current?.focus({ preventScroll: true })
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

  function begin() {
    edit?.onEditingChange(true)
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
  function focus() {
    setFocused(true)
  }
  function blur() {
    setFocused(false)
  }

  const value = (
    <span id={valueId} className={area ? 'min-w-0' : 'min-w-0 truncate'}>
      {children ?? <span className="text-placeholder">{emptyText}</span>}
    </span>
  )
  return (
    <div
      className="group flex min-w-0 items-start"
      data-active={focused ? '' : undefined}
      onFocus={focus}
      onBlur={blur}
    >
      <dt
        className={
          area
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
      <dd
        className="min-w-0 grow"
        aria-describedby={edit ? undefined : description}
        aria-invalid={edit ? undefined : invalid}
      >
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
                  {content}
                </FieldStatusContext.Provider>
              </div>
            ) : (
              <>
                {area && <TextareaMirror value={area.value} />}
                {edit && !separate ? (
                  <BaseButton
                    ref={action}
                    type="button"
                    aria-describedby={description}
                    aria-invalid={invalid}
                    onClick={begin}
                    className={valueBox({
                      interactive: true,
                      multiline,
                    })}
                  >
                    <span className="sr-only">{edit.label}</span>
                    {value}
                  </BaseButton>
                ) : (
                  <div className={valueBox({ multiline })}>{value}</div>
                )}
              </>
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
      </dd>
    </div>
  )
}
