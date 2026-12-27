import { Select as BaseSelect } from '@base-ui/react/select'
import { Check, ChevronDown } from '@aster/ui/icons'
import { FormControl, controlBox, useRequestedFocus } from './form-control'
import { popupSurface } from './popup-surface'
import { useScope } from './scope'
import { Tag, type TagProps } from './tag'

export type SelectOption = {
  readonly value: string
  readonly label: string
  readonly hue?: TagProps['hue'] | undefined
  readonly disabled?: boolean | undefined
}
export type SelectProps = {
  focusRequest?: object | undefined
  placeholder?: string
  label: string
  labelHidden?: boolean
  options: readonly SelectOption[]
  value: string
  onValueChange: (value: string) => void
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  size?: 'sm' | 'md' // default 'md'
  disabled?: boolean
  error?: string | undefined
}
export function Select({
  focusRequest,
  placeholder,
  label,
  labelHidden,
  options,
  value,
  onValueChange,
  defaultOpen,
  onOpenChange,
  size,
  disabled,
  error,
}: SelectProps) {
  function change(next: string | null) {
    if (next !== null) onValueChange(next)
  }
  const trigger = useRequestedFocus<HTMLButtonElement>(focusRequest)
  const { host } = useScope()
  const selected = placeholder !== undefined && value === '' ? null : value
  const chosen = options.find((option) => option.value === selected)
  return (
    <FormControl label={label} labelHidden={labelHidden} error={error}>
      {({ id, labelId, invalid, description }) => (
        <BaseSelect.Root<string>
          id={id}
          items={options}
          value={selected}
          disabled={disabled}
          onValueChange={change}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
        >
          <BaseSelect.Trigger
            ref={trigger}
            aria-labelledby={labelId}
            aria-invalid={invalid}
            aria-describedby={description}
            className={controlBox({ size, trigger: true })}
          >
            <BaseSelect.Value
              placeholder={placeholder}
              className="min-w-0 flex-1 truncate data-placeholder:text-placeholder"
            >
              {chosen?.hue === undefined ? undefined : (
                <Tag hue={chosen.hue}>{chosen.label}</Tag>
              )}
            </BaseSelect.Value>
            <ChevronDown size="sm" />
          </BaseSelect.Trigger>
          <BaseSelect.Portal container={host}>
            <BaseSelect.Positioner
              align="start"
              sideOffset={6}
              alignItemWithTrigger={false}
              className="z-popover min-w-(--anchor-width)"
            >
              <BaseSelect.Popup className={popupSurface({ kind: 'select' })}>
                {options.map((option) => (
                  <BaseSelect.Item
                    key={option.value}
                    value={option.value}
                    label={option.label}
                    disabled={option.disabled}
                    className="flex min-h-control-md cursor-pointer items-center gap-2 rounded-xs px-2 text-body select-none data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-accent"
                  >
                    <BaseSelect.ItemText>
                      {option.hue === undefined ? (
                        option.label
                      ) : (
                        <Tag hue={option.hue}>{option.label}</Tag>
                      )}
                    </BaseSelect.ItemText>
                    <span className="ml-auto size-4 shrink-0">
                      <BaseSelect.ItemIndicator>
                        <Check size="sm" />
                      </BaseSelect.ItemIndicator>
                    </span>
                  </BaseSelect.Item>
                ))}
              </BaseSelect.Popup>
            </BaseSelect.Positioner>
          </BaseSelect.Portal>
        </BaseSelect.Root>
      )}
    </FormControl>
  )
}
