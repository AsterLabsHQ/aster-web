import { cn } from './cn'
import { controlBox, FormControl } from './form-control'

export type TextareaProps = {
  label: string
  labelHidden?: boolean
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  error?: string
  disabled?: boolean
}

export function TextareaMirror({ value }: { value: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        controlBox({ size: 'area' }),
        'invisible max-h-textarea-max min-h-textarea-min overflow-hidden',
      )}
    >
      {value}
      {'\n'}
    </div>
  )
}

export function Textarea({
  label,
  labelHidden,
  value,
  onValueChange,
  placeholder,
  error,
  disabled,
}: TextareaProps) {
  return (
    <FormControl label={label} labelHidden={labelHidden} error={error}>
      {({ id, invalid, description }) => (
        <div className="grid min-w-0">
          <TextareaMirror value={value} />
          <textarea
            id={id}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            onChange={(event) => {
              onValueChange(event.currentTarget.value)
            }}
            aria-invalid={invalid}
            aria-describedby={description}
            className={cn(
              controlBox({ size: 'area' }),
              'min-h-0 resize-none self-stretch overflow-y-auto',
            )}
          />
        </div>
      )}
    </FormControl>
  )
}
