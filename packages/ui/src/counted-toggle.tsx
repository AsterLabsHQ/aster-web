import type { IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { button, type ButtonProps } from './controls'
import { IconButtonControl } from './icon-button'

// Two APG buttons. Reading the list stays possible during a change to membership.
export function CountedToggle({
  icon,
  label,
  pressed,
  disabled,
  count,
  countLabel,
  onToggle,
  onCount,
  countRef,
}: {
  readonly icon: IconName
  readonly label: string
  readonly pressed: boolean
  readonly disabled: boolean
  readonly count: string
  readonly countLabel: string
  readonly onToggle: () => void
  readonly onCount: () => void
  readonly countRef?: ButtonProps['triggerRef']
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <IconButtonControl
        showLabel
        action={{
          icon,
          label,
          pressed,
          disabled,
          keepsFocus: true,
          onClick: onToggle,
        }}
      />
      <BaseButton
        ref={countRef}
        type="button"
        aria-label={countLabel}
        onClick={onCount}
        className={button({ variant: 'ghost', size: 'sm' })}
      >
        <span className="tabular-nums">{count}</span>
      </BaseButton>
    </span>
  )
}
