import { Slider } from '@base-ui/react/slider'
import { useState } from 'react'
import { useRequestedFocus } from './form-control'
import { IconButton } from './icon-button'

export type StepSliderProps = {
  label: string
  lessLabel: string
  moreLabel: string
  // From the least to the most.
  options: readonly { readonly value: string; readonly label: string }[]
  value: string
  onValueChange: (value: string) => void
}

// A few named steps in a fixed order, such as the zoom of a chart.
export function StepSlider({
  label,
  lessLabel,
  moreLabel,
  options,
  value,
  onValueChange,
}: StepSliderProps) {
  const index = options.findIndex((option) => option.value === value)
  const shown = options.at(index)
  if (index < 0 || !shown) throw RangeError('STEP_SLIDER_VALUE')
  function go(next: number) {
    const option = next < 0 ? undefined : options.at(next)
    if (option && option.value !== value) onValueChange(option.value)
  }
  // A button at its end stops working and would lose the focus.
  const [ended, setEnded] = useState<object>()
  const thumb = useRequestedFocus<HTMLInputElement>(ended)
  function press(next: number) {
    go(next)
    if (next === 0 || next === options.length - 1) setEnded({})
  }
  function less() {
    press(index - 1)
  }
  function more() {
    press(index + 1)
  }
  function valueText(_text: string, at: number) {
    return options.at(at)?.label ?? ''
  }
  return (
    <fieldset aria-label={label} className="flex items-center gap-1">
      <IconButton
        icon="Minus"
        label={lessLabel}
        disabled={index === 0}
        onClick={less}
      />
      <Slider.Root
        value={index}
        min={0}
        max={options.length - 1}
        step={1}
        onValueChange={go}
      >
        <Slider.Control className="flex h-6 w-24 cursor-pointer touch-none items-center select-none">
          <Slider.Track className="h-1 w-full rounded-full bg-muted-hover">
            <Slider.Indicator className="rounded-full bg-primary" />
            <Slider.Thumb
              inputRef={thumb}
              aria-label={label}
              getAriaValueText={valueText}
              className="size-3 rounded-full border border-primary bg-card shadow-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <IconButton
        icon="Plus"
        label={moreLabel}
        disabled={index === options.length - 1}
        onClick={more}
      />
      <output className="text-caption text-muted-foreground">
        {shown.label}
      </output>
    </fieldset>
  )
}
