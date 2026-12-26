import type { OptionHue } from '@aster/tokens'
import { cva } from 'class-variance-authority'
import { Fragment, type ReactNode } from 'react'
import { Glyph } from './glyph'
import type { IconName } from '@aster/ui/icons'
import { visibleChoices } from './picker-items'
import { Tag } from './tag'

const value = cva('min-w-0 truncate', {
  variants: {
    tone: {
      text: '',
      muted: 'text-muted-foreground',
      date: 'tabular-nums',
      destructive: 'text-destructive-text',
      warning: 'text-warning-text',
      link: 'cursor-pointer rounded-sm text-link',
    },
  },
})

export function GridValue({
  children,
  tone: contentTone = 'text',
  muted = false,
}: {
  children: ReactNode
  tone?: 'text' | 'muted' | 'date' | 'destructive' | 'warning' | 'link'
  muted?: boolean
}) {
  const tone = muted ? 'muted' : contentTone
  return <span className={value({ tone })}>{children}</span>
}

export type GridMark = { readonly icon: IconName; readonly label: string }

export function GridOptions({
  options,
  marks = [],
  width,
  overflowText,
  overflowLabel,
}: {
  options: readonly {
    label: string
    hue: OptionHue
    variant?: 'subtle' | 'solid' | undefined
  }[]
  marks?: readonly GridMark[] | undefined
  width: number | undefined
  overflowText: (hidden: number) => string
  overflowLabel: (hidden: number) => string
}) {
  // Each tag gets up to 80 px. Allow for cell padding, the divider and gaps,
  // reserving 40 px for the localized count only when the tags would overflow.
  // Each mark takes 18 px. The first tag always shows, if only a part of it.
  const visible =
    width === undefined
      ? options.length
      : Math.max(
          Math.min(1, options.length),
          visibleChoices(
            options.length,
            width - 17 - marks.length * 18,
            (index) => (index === options.length - 1 ? 80 : 84),
            () => 40,
          ),
        )
  const hidden = options.length - visible
  return (
    <div
      className={
        width === undefined
          ? 'flex min-w-0 flex-wrap items-center gap-1'
          : 'flex min-w-0 items-center gap-1'
      }
    >
      {options.slice(0, visible).map(({ hue, label, variant }, index) => (
        <Fragment key={index}>
          <span className="inline-flex max-w-20 min-w-0">
            <Tag hue={hue} variant={variant}>
              {label}
            </Tag>
          </span>
        </Fragment>
      ))}
      {hidden > 0 && (
        <>
          <span
            aria-hidden="true"
            className="truncate text-caption text-muted-foreground"
          >
            {overflowText(hidden)}
          </span>
          <span className="sr-only">{overflowLabel(hidden)}</span>
        </>
      )}
      {marks.map(({ icon, label }) => (
        <span
          key={label}
          title={label}
          className="inline-flex shrink-0 text-muted-foreground"
        >
          <Glyph name={icon} size="sm" />
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </div>
  )
}
