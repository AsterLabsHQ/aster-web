import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { useState, type ReactNode, type Ref } from 'react'
import { HintLink } from './app-rail'
import type { NavTarget } from './nav-target'
import { ListRow, NoticeGroup, NoticeList } from './notice-list'
import { ProgressBar } from './progress-bar'
import { Tag, type TagProps } from './tag'
import { TooltipPortal } from './tooltip'

export type GroupedLinkRow = {
  readonly id: string
  // Without it the row leads nowhere and is no link.
  readonly to?: NavTarget | undefined
  readonly mark: ReactNode
  readonly code?: string | undefined
  readonly title: string
  readonly finished: boolean
  readonly facts: readonly string[]
  readonly tag?:
    | {
        readonly label: string
        readonly hue: TagProps['hue']
        readonly variant?: TagProps['variant']
      }
    | undefined
  readonly end?:
    | {
        readonly text: string
        readonly full: string
        readonly tone: 'quiet' | 'danger' | 'strong'
      }
    | undefined
  // How much of it is done. The text at the end says the same.
  readonly progress?:
    { readonly value: number; readonly max: number } | undefined
  // Includes the full text of anything that can be shortened.
  readonly hint: string
}

export type GroupedLinkListProps = {
  readonly groups: readonly {
    readonly id: string
    readonly title: string
    readonly count?: string | undefined
    readonly rows: readonly GroupedLinkRow[]
  }[]
  // The row that gets the focus back, even if it moves to another group.
  readonly opened?: string | undefined
  readonly focusRef?: Ref<HTMLAnchorElement> | undefined
  // What the rows belong to, in the same column above them.
  readonly header?: ReactNode
  readonly footer?: ReactNode
}

const endText = cva('min-w-0 truncate text-caption tabular-nums', {
  variants: {
    tone: {
      quiet: 'text-muted-foreground',
      danger: 'font-medium text-destructive-text',
      strong: 'font-semibold text-warning-text',
    },
  },
})

function Fact({ text }: { text: string }) {
  return <span className="min-w-0 truncate">{text}</span>
}

function EndText({ tone, text, full }: NonNullable<GroupedLinkRow['end']>) {
  return (
    <span className={endText({ tone })}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{full}</span>
    </span>
  )
}

function LinkContent({
  row: { mark, code, title, finished, facts, tag, progress, end },
}: {
  row: GroupedLinkRow
}) {
  return (
    <>
      <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
        {mark}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex min-w-0 grow basis-48 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-2">
            {code !== undefined && (
              <span className="max-w-1/3 shrink-0 truncate text-caption text-muted-foreground tabular-nums">
                {code}
              </span>
            )}
            <span
              className={
                finished
                  ? 'min-w-0 truncate text-body text-muted-foreground'
                  : 'min-w-0 truncate text-body font-medium'
              }
            >
              {title}
            </span>
          </span>
          {facts.length > 0 && (
            <span className="flex min-w-0 flex-wrap gap-x-3 text-caption text-muted-foreground">
              {facts.map((fact, index) => (
                <Fact key={index} text={fact} />
              ))}
            </span>
          )}
        </span>
        {(tag ?? progress ?? end) !== undefined && (
          <span className="ml-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-0.5">
            {tag && (
              <span className="inline-flex max-w-24 min-w-0">
                <Tag hue={tag.hue} variant={tag.variant}>
                  {tag.label}
                </Tag>
              </span>
            )}
            {progress && (
              <span className="w-24">
                <ProgressBar value={progress.value} max={progress.max} />
              </span>
            )}
            {end && <EndText text={end.text} full={end.full} tone={end.tone} />}
          </span>
        )}
      </span>
    </>
  )
}

// APG Link. A row with an address is a single native link, including its mark and tag.
export function GroupedLinkList({
  groups,
  opened,
  focusRef,
  header,
  footer,
}: GroupedLinkListProps) {
  const [handle] = useState(() => Tooltip.createHandle<string>())
  return (
    <NoticeList>
      {header}
      {groups.map(({ id, title, count, rows }) => (
        <NoticeGroup
          key={id}
          title={count === undefined ? title : title + ' ' + count}
        >
          {rows.map((row) => (
            <ListRow key={row.id}>
              {row.to ? (
                <HintLink
                  item={row.to}
                  summary={{
                    handle,
                    text: row.hint,
                    focusRef: opened === row.id ? focusRef : undefined,
                  }}
                >
                  <LinkContent row={row} />
                </HintLink>
              ) : (
                <div className="flex min-w-0 flex-1 items-start gap-2 px-4 py-2">
                  <LinkContent row={row} />
                </div>
              )}
            </ListRow>
          ))}
        </NoticeGroup>
      ))}
      {footer}
      <Tooltip.Root handle={handle}>
        {({ payload }) =>
          payload === undefined ? null : <TooltipPortal content={payload} />
        }
      </Tooltip.Root>
    </NoticeList>
  )
}
