import { Fieldset } from '@base-ui/react/fieldset'
import { useContext, useId, useState, type KeyboardEvent } from 'react'
import { FieldStatusContext } from './form-control'
import { imeConfirmation, isNativeComposing } from './input-focus'
import { CardAction } from './node-card'
import { Textarea } from './textarea'

export type AgentQuestionProps = {
  readonly label: string
  readonly text: string
  readonly answer?: {
    readonly label: string
    readonly value: string
    readonly onValueChange: (value: string) => void
    readonly submitLabel: string
    readonly onSubmit: () => void
    readonly hint?: string
    readonly pending?: string
    readonly error?: string
  }
  readonly note?: string
}

function useAnswerStatus(hintId: string | undefined) {
  const field = useContext(FieldStatusContext)
  if (hintId === undefined) return field
  return {
    invalid: field?.invalid === true,
    description: [field?.description, hintId].filter(Boolean).join(' '),
  }
}

function submitAction(answer: NonNullable<AgentQuestionProps['answer']>) {
  return {
    label: answer.submitLabel,
    onSelect: answer.onSubmit,
    pending: answer.pending,
  }
}

export function AgentQuestion({
  label,
  text,
  answer,
  note,
}: AgentQuestionProps) {
  const hintId = useId()
  const status = useAnswerStatus(
    answer?.hint === undefined ? undefined : hintId,
  )
  const [composing, setComposing] = useState(false)
  const empty = answer === undefined || answer.value.trim() === ''
  const busy = answer?.pending !== undefined
  function key(event: KeyboardEvent<HTMLElement>) {
    if (composing || imeConfirmation(event) || isNativeComposing(event)) {
      event.stopPropagation()
      return
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      if (!busy && !empty && !event.repeat) answer.onSubmit()
    }
  }
  function start() {
    setComposing(true)
  }
  function end() {
    setComposing(false)
  }
  return (
    <Fieldset.Root
      onKeyDown={key}
      aria-label={label}
      onCompositionStart={start}
      onCompositionEnd={end}
      className="flex min-w-0 flex-col gap-2 rounded-sm bg-option-yellow-subtle p-3 text-body wrap-anywhere text-foreground"
    >
      <p className="text-caption font-medium text-option-yellow-text">
        {label}
      </p>
      <p className="whitespace-pre-wrap">{text}</p>
      {answer ? (
        <>
          <FieldStatusContext.Provider value={status}>
            <Textarea
              label={answer.label}
              labelHidden
              value={answer.value}
              onValueChange={answer.onValueChange}
              readOnly={busy}
              error={answer.error}
            />
          </FieldStatusContext.Provider>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {answer.hint !== undefined && (
              <span
                id={hintId}
                className="flex-1 text-caption whitespace-pre-wrap text-option-yellow-text"
              >
                {answer.hint}
              </span>
            )}
            <CardAction disabled={empty} action={submitAction(answer)} />
          </div>
        </>
      ) : (
        note !== undefined && (
          <p className="text-caption whitespace-pre-wrap text-option-yellow-text">
            {note}
          </p>
        )
      )}
    </Fieldset.Root>
  )
}
