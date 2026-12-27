import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { cva } from 'class-variance-authority'
import { useRef, useState, type KeyboardEvent } from 'react'
import { EmptyState } from './empty-state'
import { IconButton } from './icon-button'
import { OverlayHost, useScope } from './scope'
import { DialogScrim } from './scrim'
import { Spinner } from './spinner'

export type FileView =
  | { readonly kind: 'loading' }
  | { readonly kind: 'image' | 'document'; readonly url: string }
  | {
      readonly kind: 'failed'
      readonly title: string
      readonly detail?: string | undefined
      readonly retry?:
        { readonly label: string; readonly onSelect: () => void } | undefined
    }

export type FileViewerProps = {
  readonly open: boolean
  readonly onClose: () => void
  // It is gone, and the focus is back.
  readonly onClosed: () => void
  readonly name: string
  readonly view: FileView
  // The browser could not show what is at the address.
  readonly onBroken: () => void
  readonly onDownload: () => void
  // The other files around this one.
  readonly others?:
    | {
        // The place of this file among them.
        readonly place: string
        readonly onPrevious?: (() => void) | undefined
        readonly onNext?: (() => void) | undefined
      }
    | undefined
  readonly labels: {
    readonly close: string
    readonly download: string
    readonly previous: string
    readonly next: string
    readonly loading: string
  }
}

const picture = cva(
  'max-h-full max-w-full object-contain motion-safe:transition-opacity motion-safe:duration-fast',
  { variants: { ready: { true: 'opacity-100', false: 'opacity-0' } } },
)

type Shown = {
  readonly url: string
  readonly name: string
  readonly onReady: () => void
  readonly onBroken: () => void
}

function ViewedImage({
  url,
  name,
  ready,
  onReady,
  onBroken,
}: Shown & { readonly ready: boolean }) {
  return (
    <img
      src={url}
      alt={name}
      referrerPolicy="no-referrer"
      onLoad={onReady}
      onError={onBroken}
      className={picture({ ready })}
    />
  )
}

function ViewedDocument({ url, name, onReady }: Omit<Shown, 'onBroken'>) {
  return (
    <iframe
      src={url}
      title={name}
      referrerPolicy="no-referrer"
      onLoad={onReady}
      className="size-full bg-card"
    />
  )
}

function Waiting({ label }: { readonly label: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
      <Spinner label={label} />
    </div>
  )
}

function FileContent({
  name,
  kind,
  url,
  loading,
  onBroken,
}: {
  readonly name: string
  readonly kind: 'image' | 'document'
  readonly url: string
  readonly loading: string
  readonly onBroken: () => void
}) {
  const [ready, setReady] = useState(false)
  function finish() {
    setReady(true)
  }
  return (
    <>
      {kind === 'image' ? (
        <ViewedImage
          url={url}
          name={name}
          ready={ready}
          onReady={finish}
          onBroken={onBroken}
        />
      ) : (
        <ViewedDocument url={url} name={name} onReady={finish} />
      )}
      {!ready && <Waiting label={loading} />}
    </>
  )
}

function ViewedFile({
  name,
  view,
  loading,
  onBroken,
}: Pick<FileViewerProps, 'name' | 'view' | 'onBroken'> & {
  readonly loading: string
}) {
  switch (view.kind) {
    case 'loading':
      return <Waiting label={loading} />
    case 'failed':
      return (
        <EmptyState
          icon="FileText"
          title={view.title}
          description={view.detail}
          alert
          action={
            view.retry && {
              label: view.retry.label,
              onClick: view.retry.onSelect,
            }
          }
        />
      )
    case 'image':
    case 'document':
      return (
        <FileContent
          key={view.url}
          name={name}
          kind={view.kind}
          url={view.url}
          loading={loading}
          onBroken={onBroken}
        />
      )
  }
}

// One file over the whole page. The arrow keys go to the files around it.
export function FileViewer({
  open,
  onClose,
  onClosed,
  name,
  view,
  onBroken,
  onDownload,
  others,
  labels,
}: FileViewerProps) {
  const { host } = useScope()
  const layer = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const { onPrevious, onNext } = others ?? {}
  function settle(shown: boolean) {
    if (!shown) onClosed()
  }
  function turn(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const go =
      event.key === 'ArrowLeft'
        ? onPrevious
        : event.key === 'ArrowRight'
          ? onNext
          : undefined
    if (!go) return
    event.preventDefault()
    go()
  }
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={onClose}
      onOpenChangeComplete={settle}
    >
      <BaseDialog.Portal
        ref={layer}
        container={host}
        className="relative z-dialog"
      >
        <DialogScrim />
        <BaseDialog.Popup
          ref={popup}
          // The first button would show its hint above the file.
          initialFocus={popup}
          onKeyDown={turn}
          className="fixed inset-4 flex flex-col overflow-hidden rounded-xl bg-popover text-body text-popover-foreground shadow-floating transition-[opacity,scale] duration-slow ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100"
        >
          <OverlayHost host={layer}>
            <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border-subtle px-4">
              <BaseDialog.Title className="min-w-0 truncate text-title">
                {name}
              </BaseDialog.Title>
              {others && (
                <BaseDialog.Description className="shrink-0 text-muted-foreground">
                  {others.place}
                </BaseDialog.Description>
              )}
              <div className="ml-auto flex shrink-0 gap-1">
                {others && (
                  <>
                    <IconButton
                      icon="ChevronLeft"
                      label={labels.previous}
                      disabled={!onPrevious}
                      keepsFocus
                      onClick={onPrevious}
                    />
                    <IconButton
                      icon="ChevronRight"
                      label={labels.next}
                      disabled={!onNext}
                      keepsFocus
                      onClick={onNext}
                    />
                  </>
                )}
                <IconButton
                  icon="Download"
                  label={labels.download}
                  onClick={onDownload}
                />
                <IconButton icon="X" label={labels.close} onClick={onClose} />
              </div>
            </header>
            <div className="relative flex min-h-0 flex-1 items-center justify-center bg-muted">
              <ViewedFile
                name={name}
                view={view}
                loading={labels.loading}
                onBroken={onBroken}
              />
            </div>
          </OverlayHost>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
