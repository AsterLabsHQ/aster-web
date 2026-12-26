import type { IconName } from '@aster/ui/icons'
import { Progress } from '@base-ui/react/progress'
import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { Fragment } from 'react'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'
import { TooltipPortal } from './tooltip'
import { useClippedText } from './use-clipped-text'

export type FileAction = {
  readonly icon: IconName
  readonly label: string
  readonly onSelect: () => void
}

export type FileItem = {
  readonly id: string
  readonly name: string
  // Tells what kind of file it is.
  readonly icon: IconName
  // Its size, or what happens to it at the moment.
  readonly detail: string
  // From 0 to 1, while the file is on its way.
  readonly progress?: number | undefined
  // The detail says what went wrong.
  readonly failed?: boolean | undefined
  // Brings the file to the person. Without it, the name is only a text.
  readonly onOpen?: (() => void) | undefined
  readonly actions: readonly FileAction[]
}

const card = cva(
  'relative flex h-12 min-w-0 items-center overflow-hidden rounded-md border bg-card pr-1',
  {
    variants: {
      failed: { true: 'border-destructive', false: 'border-border-subtle' },
    },
  },
)
const detailText = cva('truncate text-caption', {
  variants: {
    failed: { true: 'text-destructive-text', false: 'text-muted-foreground' },
  },
})

function FileFace({
  file: { name, icon, detail, failed = false, onOpen },
}: {
  readonly file: FileItem
}) {
  const { room, clipped, probe } = useClippedText(name)
  const face = (
    <>
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted text-muted-foreground">
        <Glyph name={icon} size="md" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span
          ref={room}
          className="relative truncate text-body font-medium text-foreground"
        >
          {probe}
          {name}
        </span>
        <span className={detailText({ failed })}>{detail}</span>
      </span>
    </>
  )
  const tip = clipped && <TooltipPortal content={name} />
  if (!onOpen)
    return (
      <Tooltip.Root disabled={!clipped}>
        <Tooltip.Trigger
          render={
            <div className="flex h-full min-w-0 flex-1 items-center gap-2 pl-2">
              {face}
            </div>
          }
        />
        {tip}
      </Tooltip.Root>
    )
  return (
    <Tooltip.Root disabled={!clipped}>
      <Tooltip.Trigger
        type="button"
        onClick={onOpen}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm pl-2 text-left hover:bg-accent focus-visible:-outline-offset-2 motion-safe:transition-colors motion-safe:duration-fast"
      >
        {face}
      </Tooltip.Trigger>
      {tip}
    </Tooltip.Root>
  )
}

function FileCard({ file }: { readonly file: FileItem }) {
  const { name, progress, failed = false, actions } = file
  return (
    <div className={card({ failed })}>
      <FileFace file={file} />
      {actions.length > 0 && (
        <div className="flex shrink-0 pl-1">
          {actions.map(({ icon: glyph, label, onSelect }) => (
            <IconButton
              key={label}
              icon={glyph}
              label={label}
              onClick={onSelect}
            />
          ))}
        </div>
      )}
      {progress !== undefined && (
        <Progress.Root
          value={progress}
          min={0}
          max={1}
          aria-label={name}
          className="absolute inset-x-0 bottom-0"
        >
          <Progress.Track className="h-0.5 bg-muted">
            <Progress.Indicator className="bg-primary" />
          </Progress.Track>
        </Progress.Root>
      )}
    </div>
  )
}

// Files as cards, as many beside each other as fit.
export function FileList({
  label,
  files,
}: {
  readonly label: string
  readonly files: readonly FileItem[]
}) {
  if (files.length === 0) return null
  return (
    <ul aria-label={label} className="flex min-w-0 flex-wrap gap-2">
      {files.map((file) => (
        <Fragment key={file.id}>
          <li className="w-60 max-w-full min-w-0">
            <FileCard file={file} />
          </li>
        </Fragment>
      ))}
    </ul>
  )
}
