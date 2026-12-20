import { useMeasurements, useWidth } from './use-width'

export function useClippedText(text: string) {
  const { widths, report } = useMeasurements<number>()
  const room = useWidth(0, report)
  const full = useWidth(1, report)
  const clipped = (widths.get(0) ?? Infinity) < (widths.get(1) ?? 0)
  const probe = (
    <span
      aria-hidden="true"
      className="invisible absolute size-0 overflow-hidden"
    >
      <span ref={full} className="block w-max">
        {text}
      </span>
    </span>
  )
  return { room, clipped, probe }
}
