import { useContext } from 'react'
import { cn } from './cn'
import {
  controlBox,
  FormBusyContext,
  FormControl,
  useRequestedFocus,
} from './form-control'

export type TextareaProps = {
  focusRequest?: object | undefined
  label: string
  labelHidden?: boolean
  value: string
  onValueChange: (value: string) => void
  fit?: 'limited' | 'content'
  placeholder?: string
  error?: string | undefined
  disabled?: boolean
  readOnly?: boolean
}

export function Textarea({
  focusRequest,
  label,
  labelHidden,
  value,
  onValueChange,
  fit = 'limited',
  placeholder,
  error,
  disabled,
  readOnly,
}: TextareaProps) {
  const target = useRequestedFocus<HTMLTextAreaElement>(focusRequest)
  const busy = useContext(FormBusyContext)
  return (
    <FormControl label={label} labelHidden={labelHidden} error={error}>
      {({ id, invalid, description }) => (
        <div className="relative min-w-0">
          <div
            aria-hidden="true"
            className={cn(
              controlBox({ size: 'mirror' }),
              'invisible overflow-hidden',
              fit === 'limited' && 'max-h-textarea-max min-h-textarea-min',
            )}
          >
            {value}
            {'\n'}
          </div>
          <textarea
            ref={target}
            id={id}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            readOnly={readOnly === true || busy}
            onChange={(event) => {
              onValueChange(event.currentTarget.value)
            }}
            aria-invalid={invalid}
            aria-describedby={description}
            className={cn(
              controlBox({ size: 'area' }),
              'absolute inset-0 resize-none overflow-y-auto',
            )}
          />
        </div>
      )}
    </FormControl>
  )
}
