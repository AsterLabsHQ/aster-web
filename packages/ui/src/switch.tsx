import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { Tooltip } from '@base-ui/react/tooltip'
import { useId, useRef } from 'react'
import { ChoiceText } from './choice'
import { TooltipPortal } from './tooltip'

export type SwitchProps = {
  readonly label: string
  readonly labelHidden?: boolean
  readonly description?: string | undefined
  readonly checked: boolean
  readonly onCheckedChange: (checked: boolean) => void
  readonly disabled?: boolean
  readonly pending?: string | undefined
  readonly unavailable?: string | undefined
}

export function Switch({
  label,
  labelHidden = false,
  description,
  checked,
  onCheckedChange,
  disabled,
  pending,
  unavailable,
}: SwitchProps) {
  const track = useRef<HTMLSpanElement>(null)
  const labelId = useId()
  const descriptionId = useId()
  const statusId = useId()
  const status = unavailable ?? pending
  const details = [
    status !== undefined && statusId,
    description !== undefined && descriptionId,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        disabled={unavailable === undefined}
        aria-describedby={details || undefined}
        render={
          <BaseSwitch.Root
            data-choice=""
            checked={checked}
            onCheckedChange={onCheckedChange}
            disabled={disabled}
            readOnly={status !== undefined}
            aria-busy={pending !== undefined || undefined}
            aria-disabled={unavailable !== undefined || undefined}
            aria-label={labelHidden ? label : undefined}
            aria-labelledby={labelHidden ? undefined : labelId}
            className={
              labelHidden
                ? 'group inline-flex min-h-6 w-7 items-start rounded-xs py-0.5'
                : 'group flex min-h-6 w-full items-start rounded-xs py-0.5 text-left text-body'
            }
          >
            {!labelHidden && (
              <ChoiceText
                label={label}
                labelId={labelId}
                description={description}
                descriptionId={descriptionId}
              />
            )}
            <span
              ref={track}
              data-switch-track=""
              className="mt-0.5 flex h-4 w-7 shrink-0 items-center rounded-full border border-input bg-input group-aria-disabled:opacity-60 group-data-checked:bg-primary group-data-disabled:opacity-60"
            >
              <BaseSwitch.Thumb className="flex size-3 items-center justify-center rounded-full bg-card text-input data-checked:translate-x-3 data-checked:bg-primary-foreground data-checked:text-primary motion-safe:transition-transform motion-safe:duration-base">
                {pending !== undefined && (
                  <span
                    aria-hidden="true"
                    className="size-2 animate-spin rounded-full border border-current/25 border-t-current motion-reduce:animate-none"
                  />
                )}
              </BaseSwitch.Thumb>
            </span>
          </BaseSwitch.Root>
        }
      />
      {labelHidden && description !== undefined && (
        <span id={descriptionId} className="hidden">
          {description}
        </span>
      )}
      {status !== undefined && (
        <span id={statusId} className="hidden">
          {status}
        </span>
      )}
      {unavailable !== undefined && (
        <TooltipPortal anchor={track} content={unavailable} />
      )}
    </Tooltip.Root>
  )
}
