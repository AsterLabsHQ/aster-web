import { Input as BaseInput } from '@base-ui/react/input'
import { useId } from 'react'
import { Button } from './controls'
import { FormControl } from './form-control'

export type CopyFieldProps = {
  readonly label: string
  readonly value: string
  readonly copyLabel: string
  readonly copiedLabel: string
  readonly copied: boolean
  readonly detail?: string | undefined
  readonly error?: string | undefined
  readonly focusRequest?: object | undefined
  readonly onCopy: () => void
}

// A read-only value meant to be copied and handed to someone else.
export function CopyField({
  label,
  value,
  copyLabel,
  copiedLabel,
  copied,
  detail,
  error,
  focusRequest,
  onCopy,
}: CopyFieldProps) {
  const detailId = useId()
  return (
    <FormControl label={label} error={error}>
      {({ id, invalid, description }) => (
        <>
          <div className="flex items-center gap-2">
            <BaseInput
              id={id}
              type="text"
              value={value}
              readOnly
              aria-readonly={true}
              aria-invalid={invalid}
              aria-describedby={
                [description, detail !== undefined ? detailId : undefined]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              className="h-control-lg w-full min-w-0 rounded-sm border border-input bg-sunken px-3 text-body text-card-foreground aria-invalid:border-invalid"
            />
            <Button
              variant="secondary"
              size="lg"
              icon={copied ? 'Check' : 'Clipboard'}
              focusRequest={focusRequest}
              onClick={onCopy}
            >
              {copied ? copiedLabel : copyLabel}
            </Button>
          </div>
          {detail !== undefined && (
            <p id={detailId} className="text-caption text-muted-foreground">
              {detail}
            </p>
          )}
          <output className="sr-only">{copied ? copiedLabel : ''}</output>
        </>
      )}
    </FormControl>
  )
}
