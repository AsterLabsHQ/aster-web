import { Search } from '@aster/ui/icons'
import { Input } from '@base-ui/react/input'
import { Toolbar } from '@base-ui/react/toolbar'
import { useRef, type KeyboardEvent, type Ref } from 'react'
import { ChipRemove } from './filter-chip'
import { cn } from './cn'
import { controlBox } from './form-control'
import { imeConfirmation, isNativeComposing } from './input-focus'
import { useDelayedValue } from './use-delayed-value'

export type SearchFieldProps = {
  label: string
  clearLabel: string
  placeholder: string
  value: string
  onValueChange: (text: string) => void
  onExit?: (() => void) | undefined
}

export function SearchField(props: SearchFieldProps) {
  return <SearchInput field={props} />
}

export function SearchInput({
  field,
  toolbar,
}: {
  field: SearchFieldProps
  toolbar?: {
    attach: Ref<HTMLInputElement>
    expanded: boolean
    onFocus: () => void
    onExit: () => void
    onEmptyBlur: () => void
  }
}) {
  const draft = useDelayedValue(field)
  const target = useRef<HTMLInputElement>(null)
  const toolbarAttach = toolbar?.attach
  const toolbarOnFocus = toolbar?.onFocus
  function clear() {
    target.current?.focus()
    draft.clear()
  }
  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (draft.composing || imeConfirmation(event) || isNativeComposing(event)) {
      event.stopPropagation()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      draft.flush()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (draft.text !== '') draft.clear()
      else if (toolbar) toolbar.onExit()
      else field.onExit?.()
    } else if (
      event.key === 'Home' ||
      event.key === 'End' ||
      event.key === 'ArrowRight'
    )
      event.stopPropagation()
  }
  function blur() {
    draft.flush()
    if (draft.text === '' && !draft.composing) toolbar?.onEmptyBlur()
  }
  const input = (
    <Input
      ref={target}
      data-search-field=""
      type="search"
      aria-label={field.label}
      placeholder={field.placeholder}
      value={draft.text}
      onValueChange={draft.change}
      onCompositionStart={draft.start}
      onCompositionEnd={draft.end}
      onKeyDown={key}
      onBlur={blur}
      className={cn(
        controlBox({ size: 'sm' }),
        'pl-8',
        draft.text !== '' && 'pr-7',
      )}
    />
  )
  return (
    <div
      className={
        toolbar?.expanded === true
          ? 'relative min-w-0 flex-1'
          : 'relative w-50 max-w-full min-w-0'
      }
    >
      <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-muted-foreground">
        <Search size="sm" />
      </span>
      {toolbar ? (
        <Toolbar.Input
          ref={toolbarAttach}
          onFocus={toolbarOnFocus}
          render={input}
        />
      ) : (
        input
      )}
      {draft.text !== '' && (
        <span className="absolute inset-y-0 right-0.5 flex items-center py-0.5">
          <ChipRemove label={field.clearLabel} onRemove={clear} keepFocus />
        </span>
      )}
    </div>
  )
}
