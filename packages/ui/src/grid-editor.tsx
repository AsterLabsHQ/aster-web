import { Input as BaseInput } from '@base-ui/react/input'
import { Popover as BasePopover } from '@base-ui/react/popover'
import {
  useCallback,
  useId,
  useRef,
  type RefObject,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { cn } from './cn'
import type { OverlayAlign, OverlaySide } from './overlay-types'
import { useScope } from './scope'

export function isNativeComposing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing
}

export function useEditorFocus() {
  const nodeRef = useRef<HTMLInputElement | null>(null)
  const focus = useCallback((selectAll = false) => {
    const element = nodeRef.current
    if (!element) return
    element.focus({ preventScroll: true })
    if (selectAll) element.select()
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
            id={id}
            role={invalid ? 'alert' : 'status'}
            initialFocus={false}
            finalFocus={false}
            className={cn(
              'max-w-(--available-width) origin-(--transform-origin) rounded-xs px-2 py-1 text-caption font-medium wrap-anywhere shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
              invalid
                ? 'bg-destructive-subtle text-destructive-text'
                : 'bg-warning-subtle text-warning-text',
            )}
          >
            {message}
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

function createComposition() {
  let draft: string | undefined
  return {
    start(value: string) {
      draft = value
    },
    active() {
      return draft !== undefined
    },
    end() {
      const value = draft
      draft = undefined
      return value
    },
  }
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
  const composingRef = useRef(createComposition())
  const messageId = useId()

  function handleCompositionStart() {
    composingRef.current.start(value)
  }

  function handleCompositionEnd() {
    const final = composingRef.current.end()
    if (final !== undefined) onValueChange(final, false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    event.stopPropagation()
    onEditorKey(
      event,
      composingRef.current.active() || isNativeComposing(event),
    )
  }

  function handleChange(next: string) {
    const composing = composingRef.current.active()
    if (composing) composingRef.current.start(next)
    onValueChange(next, composing)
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
        onBlur={onBlurEditor}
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
