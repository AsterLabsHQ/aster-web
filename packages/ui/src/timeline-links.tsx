import { useId, type RefCallback } from 'react'
import { cn } from './cn'

export type TimelineLink = {
  readonly id: string
  readonly d: string
  readonly proposed?: boolean | undefined
  readonly highlighted: boolean
  readonly critical: boolean
  readonly violated: boolean
  readonly start: 'none' | 'circle'
  readonly end: 'none' | 'circle' | 'arrow' | 'arrow-high' | 'arrow-low'
}

const tones = ['normal', 'warning', 'critical', 'highlight'] as const
type Tone = (typeof tones)[number]

const arrowPaint = {
  highlight: 'fill-ring',
  critical: 'fill-timeline-critical',
  warning: 'fill-warning-text',
  normal: 'fill-timeline-link',
}

const linkPaint = {
  highlight: 'stroke-ring stroke-2',
  critical: 'stroke-timeline-critical stroke-2',
  warning: 'stroke-warning-text stroke-1',
  normal: 'stroke-timeline-link stroke-1',
}

function toneOf(line: TimelineLink): Tone {
  if (line.highlighted) return 'highlight'
  if (line.critical) return 'critical'
  return line.violated ? 'warning' : 'normal'
}

function markerUrl(id: string, shape: TimelineLink['end']) {
  return shape === 'none' ? undefined : 'url(#' + id + '-' + shape + ')'
}

function Markers({ id, tone }: { id: string; tone: Tone }) {
  const head = <polygon points="0,0 7,3.5 0,7" className={arrowPaint[tone]} />
  return (
    <>
      <marker
        id={id + '-arrow'}
        markerUnits="userSpaceOnUse"
        orient="auto"
        refX={1}
        refY={3.5}
        markerWidth={7}
        markerHeight={7}
      >
        {head}
      </marker>
      <marker
        id={id + '-arrow-high'}
        markerUnits="userSpaceOnUse"
        orient="auto"
        refX={1}
        refY={4}
        markerWidth={7}
        markerHeight={7}
      >
        {head}
      </marker>
      <marker
        id={id + '-arrow-low'}
        markerUnits="userSpaceOnUse"
        orient="auto"
        refX={1}
        refY={3}
        markerWidth={7}
        markerHeight={7}
      >
        {head}
      </marker>
      <marker
        id={id + '-circle'}
        markerUnits="userSpaceOnUse"
        refX={3}
        refY={3}
        markerWidth={6}
        markerHeight={6}
      >
        <circle
          cx={3}
          cy={3}
          r={2}
          className={cn('fill-card', linkPaint[tone])}
        />
      </marker>
    </>
  )
}

function markerDefinitions(prefix: string) {
  return tones.map((tone) => (
    <Markers key={tone} id={prefix + tone} tone={tone} />
  ))
}

function DependencyPath({
  draft = false,
  line,
  prefix,
  highlighting,
}: {
  draft?: boolean
  line: TimelineLink
  prefix: string
  highlighting: boolean
}) {
  const tone = toneOf(line)
  const id = prefix + tone
  return (
    <path
      data-dependency={draft ? undefined : line.id}
      data-link-draft={draft ? '' : undefined}
      data-link-proposed={line.proposed === true ? '' : undefined}
      data-highlighted={line.highlighted ? '' : undefined}
      data-critical={line.critical ? '' : undefined}
      d={line.d}
      markerStart={markerUrl(id, line.start)}
      markerEnd={markerUrl(id, line.end)}
      strokeDasharray={line.violated ? '4 3' : undefined}
      className={cn(
        'fill-none duration-fast motion-safe:transition-opacity',
        linkPaint[tone],
        highlighting && !line.highlighted && 'opacity-40',
      )}
    />
  )
}

export function TimelineLinks({
  draft,
  layerRef,
  lines,
  highlighting,
}: {
  layerRef: RefCallback<HTMLDivElement>
  draft?: TimelineLink | undefined
  lines: readonly TimelineLink[]
  highlighting: boolean
}) {
  const prefix = useId()
  return (
    <div
      aria-hidden="true"
      ref={layerRef}
      className="pointer-events-none absolute top-0 left-0 h-(--timeline-height) w-(--timeline-width) translate-y-(--lane-y)"
    >
      <svg
        aria-hidden="true"
        data-timeline-links=""
        className="pointer-events-none block h-full w-full overflow-hidden"
      >
        <defs>{markerDefinitions(prefix)}</defs>
        {lines.map((line) => (
          <DependencyPath
            key={line.id}
            line={line}
            prefix={prefix}
            highlighting={highlighting}
          />
        ))}
        {draft && (
          <DependencyPath
            draft
            line={draft}
            prefix={prefix}
            highlighting={false}
          />
        )}
      </svg>
    </div>
  )
}

export function TimelineLinkLabel({
  ref,
  text,
  left,
  below,
}: {
  left: boolean
  below: boolean
  ref: RefCallback<HTMLSpanElement>
  text: string
}) {
  return (
    <span
      ref={ref}
      className="pointer-events-none absolute top-0 left-0 translate-x-(--bar-x) translate-y-(--lane-y)"
    >
      <span
        data-link-label=""
        className={cn(
          'absolute w-max max-w-90 rounded-xs bg-tooltip px-2 py-1 text-caption text-balance text-tooltip-foreground',
          left ? 'right-2' : 'left-2',
          below ? 'top-6' : 'bottom-6',
        )}
      >
        {text}
      </span>
    </span>
  )
}
