import { Fragment, useRef, useState, type ReactNode } from 'react'
import { Button } from './controls'
import { bringsFiles, droppedFiles, takeFiles } from './file-transfer'
import { IconButton } from './icon-button'

// What the caller learns about a file. Only the calls to the server read its bytes.
export type ChosenFile = {
  readonly name: string
  readonly size: number
  readonly type: string
}
type Choose = (files: readonly ChosenFile[]) => void

// Opens the file chooser of the system.
export function FileButton({
  label,
  compact = false,
  disabled = false,
  focusRequest,
  onChoose,
}: {
  readonly label: string
  // Only the icon, with the label as its tooltip.
  readonly compact?: boolean
  readonly disabled?: boolean | undefined
  readonly focusRequest?: object | undefined
  readonly onChoose: Choose
}) {
  const input = useRef<HTMLInputElement>(null)
  const [turn, setTurn] = useState(0)
  function open() {
    input.current?.click()
  }
  return (
    <>
      {/* A new one each time, so the same file can be chosen again. */}
      <Fragment key={turn}>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label={label}
          onChange={(event) => {
            onChoose(takeFiles(event.currentTarget))
            setTurn(turn + 1)
          }}
        />
      </Fragment>
      {compact ? (
        <IconButton
          icon="Paperclip"
          label={label}
          disabled={disabled}
          focusRequest={focusRequest}
          onClick={open}
        />
      ) : (
        <Button
          variant="ghost"
          size="sm"
          icon="Paperclip"
          disabled={disabled}
          focusRequest={focusRequest}
          onClick={open}
        >
          {label}
        </Button>
      )}
    </>
  )
}

// Takes files that somebody drops anywhere on its content.
export function FileDrop({
  label,
  onDrop,
  children,
}: {
  // Shown over the content while files are above it.
  readonly label: string
  // Without it, nobody can add files here.
  readonly onDrop: Choose | undefined
  readonly children: ReactNode
}) {
  // Entering a child leaves its parent, so the depth tells when they are really gone.
  const [depth, setDepth] = useState(0)
  if (!onDrop) return children
  return (
    <div
      className="relative min-w-0"
      onDragEnter={(event) => {
        if (bringsFiles(event)) setDepth(depth + 1)
      }}
      onDragLeave={(event) => {
        if (bringsFiles(event)) setDepth(Math.max(0, depth - 1))
      }}
      onDragOver={(event) => {
        // Without it, the browser opens the file in place of the page.
        if (bringsFiles(event)) event.preventDefault()
      }}
      onDrop={(event) => {
        if (!bringsFiles(event)) return
        event.preventDefault()
        setDepth(0)
        onDrop(droppedFiles(event))
      }}
    >
      {children}
      {depth > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-sticky flex items-center justify-center rounded-md border-2 border-dashed border-selected-foreground bg-selected text-body font-medium text-selected-foreground"
        >
          {label}
        </div>
      )}
    </div>
  )
}
