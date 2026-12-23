import { Bot, Check } from '@aster/ui/icons'
import { ScrollArea } from '@base-ui/react/scroll-area'
import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'

type Children = { readonly children: ReactNode }

export function TextBody({ children }: Children) {
  return (
    <div className="flex min-w-0 flex-col gap-2 text-body-lg wrap-anywhere">
      {children}
    </div>
  )
}

// Without a level it does not belong to the outline of the page.
export function TextHeading({
  level,
  children,
}: Children & { readonly level?: 4 | 5 | 6 | undefined }) {
  switch (level) {
    case 4:
      return <h4 className="font-semibold">{children}</h4>
    case 5:
      return <h5 className="font-semibold">{children}</h5>
    case 6:
      return <h6 className="font-semibold">{children}</h6>
    case undefined:
      return <p className="font-semibold">{children}</p>
  }
}

export function TextBreak() {
  return <br />
}

export function TextMark({
  kind,
  children,
}: Children & { readonly kind: 'bold' | 'italic' | 'strike' }) {
  if (kind === 'bold')
    return <strong className="font-semibold">{children}</strong>
  if (kind === 'italic') return <em>{children}</em>
  return <del>{children}</del>
}

export function TextQuote({ children }: Children) {
  return (
    <blockquote className="flex min-w-0 flex-col gap-2 border-l-2 border-border pl-3 text-muted-foreground">
      {children}
    </blockquote>
  )
}

const list = cva('flex min-w-0 flex-col gap-1', {
  variants: {
    kind: {
      bullets: 'list-disc pl-5',
      numbers: 'list-decimal pl-5',
      tasks: '',
    },
  },
})

export function TextList({
  start,
  tasks,
  children,
}: Children & {
  readonly start: number | undefined
  readonly tasks: boolean
}) {
  if (start !== undefined)
    return (
      <ol data-text-list="" start={start} className={list({ kind: 'numbers' })}>
        {children}
      </ol>
    )
  const kind = tasks ? 'tasks' : 'bullets'
  return (
    <ul data-text-list="" className={list({ kind })}>
      {children}
    </ul>
  )
}

const box = cva(
  'relative mt-1 inline-flex size-3.5 shrink-0 items-center justify-center rounded-xs border select-none',
  {
    variants: {
      done: {
        true: 'border-primary bg-primary text-primary-foreground',
        false: 'border-input bg-card',
      },
    },
  },
)

export function TextItem({
  done,
  label,
  children,
}: Children & {
  // Only an item of a task list is done or not.
  readonly done: boolean | undefined
  readonly label: string
}) {
  if (done === undefined)
    return (
      <li>
        <div className="flex min-w-0 flex-col gap-1">{children}</div>
      </li>
    )
  return (
    <li data-text-task="">
      <div className="flex min-w-0 gap-2">
        <span data-checkbox-glyph="" className={box({ done })}>
          {done && <Check size="xs" />}
          <span className="sr-only">{label}</span>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
      </div>
    </li>
  )
}

export function TextRule() {
  return <hr className="my-1 border-border-subtle" />
}

const scrollPart = { role: 'group' } as const

// Only this part scrolls sideways. Base UI takes it out of the tab order while
// it has nothing to scroll.
function Sideways({ label, children }: Children & { readonly label: string }) {
  return (
    <>
      <ScrollArea.Viewport
        role={scrollPart.role}
        aria-label={label}
        className="rounded-sm focus-visible:-outline-offset-2 data-has-overflow-x:pb-2"
      >
        <ScrollArea.Content>{children}</ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar
        orientation="horizontal"
        className="flex h-2 items-center px-3"
      >
        <ScrollArea.Thumb className="h-1 rounded-xs bg-scrollbar-thumb hover:bg-scrollbar-thumb-hover" />
      </ScrollArea.Scrollbar>
    </>
  )
}

export function CodeBlock({
  label,
  text,
}: {
  readonly label: string
  readonly text: string
}) {
  return (
    <ScrollArea.Root className="min-w-0 rounded-sm bg-sunken">
      <Sideways label={label}>
        <pre className="w-max px-3 py-2 font-mono text-caption">
          <code>{text}</code>
        </pre>
      </Sideways>
    </ScrollArea.Root>
  )
}

export function SourceBlock({ text }: { readonly text: string }) {
  return (
    <pre className="min-w-0 rounded-sm bg-sunken px-3 py-2 font-mono text-caption wrap-anywhere whitespace-pre-wrap">
      {text}
    </pre>
  )
}

const cell = cva('px-3 py-1.5 align-top', {
  variants: {
    align: { start: 'text-left', center: 'text-center', end: 'text-right' },
    part: {
      head: 'bg-sunken font-medium',
      body: 'border-t border-border-subtle',
    },
  },
})

type CellProps = Children & { readonly align: 'start' | 'center' | 'end' }

function HeadCell({ align, children }: CellProps) {
  return (
    <th className={cell({ align, part: 'head' })}>
      <div className="max-w-80 min-w-10">{children}</div>
    </th>
  )
}

function BodyCell({ align, children }: CellProps) {
  return (
    <td className={cell({ align, part: 'body' })}>
      <div className="max-w-80 min-w-10">{children}</div>
    </td>
  )
}

function BodyRow({ children }: Children) {
  return <tr>{children}</tr>
}

export type TextTableProps = {
  readonly label: string
  readonly align: readonly CellProps['align'][]
  readonly rows: readonly (readonly ReactNode[])[]
}

export function TextTable({ label, align, rows }: TextTableProps) {
  const [first, ...body] = rows
  function side(index: number) {
    return align.at(index) ?? 'start'
  }
  return (
    <ScrollArea.Root className="min-w-0 overflow-hidden rounded-sm border border-border-subtle">
      <Sideways label={label}>
        <table className="w-max min-w-full text-body tabular-nums">
          {first && (
            <thead>
              <tr>
                {first.map((content, index) => (
                  <HeadCell key={index} align={side(index)}>
                    {content}
                  </HeadCell>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {body.map((row, line) => (
              <BodyRow key={line}>
                {row.map((content, index) => (
                  <BodyCell key={index} align={side(index)}>
                    {content}
                  </BodyCell>
                ))}
              </BodyRow>
            ))}
          </tbody>
        </table>
      </Sideways>
    </ScrollArea.Root>
  )
}

export function InlineCode({ text }: { readonly text: string }) {
  return (
    <code className="rounded-xs bg-sunken px-1 py-0.5 font-mono text-caption">
      {text}
    </code>
  )
}

export function TextLink({
  href,
  children,
}: Children & { readonly href: string }) {
  if (!/^(?:https?|mailto):/i.test(href)) return children
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="rounded-xs text-link underline underline-offset-2"
    >
      {children}
    </a>
  )
}

export type MentionProps = { readonly name: string; readonly agent: boolean }

export function Mention({ name, agent }: MentionProps) {
  return (
    <span className="rounded-xs bg-selected box-decoration-clone px-1 font-medium text-selected-foreground">
      {agent ? (
        <span className="whitespace-nowrap">
          <span className="mr-0.5 inline-block align-text-bottom">
            <Bot size="sm" />
          </span>
          <>@</>
        </span>
      ) : (
        <>@</>
      )}
      {name}
    </span>
  )
}
