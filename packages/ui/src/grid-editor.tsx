import { Input as BaseInput } from '@base-ui/react/input'
import { Popover as BasePopover } from '@base-ui/react/popover'
import {
  useCallback,
  useId,
  useRef,
  useState,
  type CompositionEvent,
  type FocusEvent,
  type RefObject,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { cn } from './cn'
import type { OverlayAlign, OverlaySide } from './overlay-types'
import { useScope } from './scope'

export function imeConfirmation(event: { readonly keyCode: number }) {
  return event.keyCode === 229
}

export function isNativeComposing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing
}

export function selectEditorText(input: HTMLInputElement) {
  input.select()
}

export function stillFocused(element: HTMLElement) {
  return element.ownerDocument.activeElement === element
}

export function holdsFocus(element: HTMLElement) {
  return element.contains(element.ownerDocument.activeElement)
}

export function leftEditor({ currentTarget }: FocusEvent<HTMLInputElement>) {
  // Switching windows blurs the input without moving focus within its document.
  return !stillFocused(currentTarget)
}

export function useEditorFocus() {
  const nodeRef = useRef<HTMLInputElement | null>(null)
  const focus = useCallback((selectAll = false) => {
    const element = nodeRef.current
    if (!element) return
    element.focus({ preventScroll: true })
    if (selectAll) selectEditorText(element)
  }, [])
  return { attach: nodeRef, focus }
}

function GridTextMessagePopup({
  anchor,
  id,
  invalid,
  message,
  side = 'bottom',
  align = 'start',
}: {
  anchor: RefObject<HTMLInputElement | null>
  id: string
  invalid: boolean
  message: string
  side?: OverlaySide
  align?: OverlayAlign
}) {
  const { host } = useScope()
  return (
    <BasePopover.Root open>
      <BasePopover.Portal container={host}>
        <BasePopover.Positioner
          anchor={anchor}
          side={side}
          align={align}
          sideOffset={4}
          className="pointer-events-none z-popover"
        >
          <BasePopover.Popup
            role="presentation"
            initialFocus={false}
            finalFocus={false}
            className={cn(
              'block max-w-(--available-width) origin-(--transform-origin) rounded-xs px-2 py-1 text-caption font-medium wrap-anywhere shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
              invalid
                ? 'bg-destructive-subtle text-destructive-text'
                : 'bg-warning-subtle text-warning-text',
            )}
          >
            <output>
              <span id={id}>{message}</span>
            </output>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}

export type GridTextEditorProps = {
  inputRef: RefObject<HTMLInputElement | null>
  label: string
  value: string
  placeholder?: string | undefined
  error?: string | undefined
  conflictHint?: string | undefined
  onValueChange: (value: string, composing: boolean) => void
  onEditorKey: (event: KeyboardEvent<HTMLElement>, composing: boolean) => void
  onFocusEditor: () => void
  onBlurEditor: () => void
}

function stopEditorPointer(event: PointerEvent<HTMLInputElement>) {
  event.stopPropagation()
}

export function GridTextEditor({
  inputRef,
  label,
  value,
  placeholder,
  error,
  conflictHint,
  onValueChange,
  onEditorKey,
  onFocusEditor,
  onBlurEditor,
}: GridTextEditorProps) {
  const [composing, setComposing] = useState(false)
  const messageId = useId()

  function handleCompositionStart() {
    setComposing(true)
  }

  function handleCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
    setComposing(false)
    onValueChange(event.currentTarget.value, false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    event.stopPropagation()
    onEditorKey(event, composing || isNativeComposing(event))
  }

  function handleChange(next: string) {
    onValueChange(next, composing)
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (leftEditor(event)) onBlurEditor()
  }

  const invalid = error !== undefined
  const message = error ?? conflictHint

  return (
    <>
      <BaseInput
        ref={inputRef}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={message !== undefined ? messageId : undefined}
        onValueChange={handleChange}
        onKeyDown={handleKeyDown}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        onPointerDown={stopEditorPointer}
        onFocus={onFocusEditor}
        onBlur={handleBlur}
        className="h-full w-full min-w-0 bg-transparent text-body text-card-foreground outline-none placeholder:text-placeholder"
      />
      {message !== undefined && (
        <GridTextMessagePopup
          anchor={inputRef}
          id={messageId}
          invalid={invalid}
          message={message}
        />
      )}
    </>
  )
}
