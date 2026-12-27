import { CircleAlert, type IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { watchMessages } from './agent-log-size'
import { SectionTitle } from './block'
import { RowActionButton } from './controls'
import { Glyph } from './glyph'
import { IconFace } from './icon-button'
import { MenuItem, MenuParts } from './menu'
import { followLink, type NavTarget } from './nav-target'
import { rowHeight } from './reorder-list/geometry'
import { useRowFocus } from './row-focus'
import { SpinnerArc } from './spinner'

export type ActionRowMenuItem = {
  readonly label: string
  readonly icon?: IconName
  readonly tone?: 'default' | 'destructive'
  // It gets the button of the menu. A dialog that it opens gives the focus back to that.
  readonly onSelect: (button: RefObject<HTMLButtonElement | null>) => void
}

export type ActionRowMenu = {
  readonly label: string
  readonly items: readonly ActionRowMenuItem[]
}

export type ActionRowBody = {
  readonly text: string
  readonly expandLabel: string
  readonly collapseLabel: string
}

export type ActionRow = {
  readonly id: string
  readonly mark?: ReactNode
  // Takes the place of a mark.
  readonly icon?: IconName | undefined
  readonly name: string
  readonly meta?: string | undefined
  readonly detail?: string | undefined
  // A longer text below the others. After three lines it can be opened.
  readonly body?: ActionRowBody | undefined
  // What the action of the row opens below its texts, with `actionExpanded`.
  readonly panel?: ReactNode
  // The name leads there.
  readonly to?: NavTarget | undefined
  // Stands in place of the name, such as a `TextLink` that leads out of the app.
  readonly link?: ReactNode
  // The state that it is in, beside the name. Usually a `Tag`.
  readonly tag?: ReactNode
  // Without an action and a menu, the row only shows something.
  readonly actionLabel?: string | undefined
  readonly actionAriaLabel?: string | undefined
  readonly actionExpanded?: boolean | undefined
  readonly onAction?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly menu?: ActionRowMenu | undefined
  readonly pending?: string | undefined
  readonly error?: string | undefined
}

export type ActionListProps = {
  readonly label: string
  readonly title?: string | undefined
  // The level of the title in the page.
  readonly level?: 2 | 3
  readonly rows: readonly ActionRow[]
  readonly empty?: ReactNode
  readonly footer?: ReactNode
}

const frame =
  'overflow-hidden rounded-md border border-border bg-card text-card-foreground focus-visible:-outline-offset-2'

function ExpandableBody({
  body,
  watch,
}: {
  readonly body: ActionRowBody
  readonly watch: ReturnType<typeof watchMessages>
}) {
  const [expandedText, setExpandedText] = useState<string>()
  const expanded = expandedText === body.text
  const [clipped, setClipped] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const outer = box.current
    const inner = content.current
    if (!outer || !inner || expanded) return
    return watch(inner, () => {
      setClipped(rowHeight(inner) > rowHeight(outer))
    })
  }, [expanded, body.text, watch])
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <div
        ref={box}
        data-action-body={expanded ? undefined : ''}
        className="w-full min-w-0"
      >
        <div
          ref={content}
          className="text-body wrap-anywhere whitespace-pre-wrap text-muted-foreground"
        >
          {body.text}
        </div>
      </div>
      {(clipped || expanded) && (
        <BaseButton
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setExpandedText(expanded ? undefined : body.text)
          }}
          className="inline-flex min-h-6 min-w-6 cursor-pointer items-center rounded-sm text-caption font-medium text-link hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
        >
          {expanded ? body.collapseLabel : body.expandLabel}
        </BaseButton>
      )}
    </div>
  )
}

function ActionItem({
  row,
  watch,
  attach,
  onEnter,
  onLeave,
}: {
  readonly row: ActionRow
  readonly watch: ReturnType<typeof watchMessages>
  readonly attach: (element: HTMLButtonElement | null) => void
  readonly onEnter: () => void
  readonly onLeave: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const errorId = useId()
  // Both the list and this row need the button of the menu.
  useLayoutEffect(() => {
    const element = menuButton.current
    if (!element) return
    attach(element)
    return () => {
      attach(null)
    }
  })
  const { to } = row
  const mark = row.icon ? <Glyph name={row.icon} size="sm" /> : row.mark
  const busy = row.pending !== undefined
  const hasError = row.error !== undefined
  const description = hasError ? errorId : undefined
  const { menu } = row
  const hasTrailing =
    row.pending !== undefined ||
    row.actionLabel !== undefined ||
    menu !== undefined
  const menuTrigger =
    menu !== undefined ? (
      <BaseMenu.Trigger
        ref={menuButton}
        aria-label={menu.label}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-describedby={description}
        data-disabled={busy ? '' : undefined}
        onFocus={onEnter}
        onBlur={menuOpen ? undefined : onLeave}
        className="group inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm data-disabled:cursor-not-allowed data-disabled:opacity-60"
      >
        <IconFace icon="Ellipsis" muted />
      </BaseMenu.Trigger>
    ) : undefined
  return (
    <li className="min-h-control-xl px-4 py-2">
      <div className="flex items-start gap-3">
        {mark != null && mark !== false && (
          <span className="flex h-control-sm w-6 shrink-0 items-center justify-center text-muted-foreground">
            {mark}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-h-control-sm min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="text-body font-medium wrap-anywhere text-foreground tabular-nums">
              {to ? (
                <a
                  href={to.href}
                  onClick={followLink(to, null)}
                  className="flex min-h-6 min-w-6 items-center rounded-sm hover:underline"
                >
                  {row.name}
                </a>
              ) : (
                (row.link ?? row.name)
              )}
            </span>
            {row.tag}
            {row.meta !== undefined && (
              <span className="text-body wrap-anywhere text-muted-foreground tabular-nums">
                {row.meta}
              </span>
            )}
          </div>
          {row.detail !== undefined && (
            <span className="min-w-0 text-caption wrap-anywhere text-muted-foreground tabular-nums">
              {row.detail}
            </span>
          )}
          {row.body !== undefined && (
            <ExpandableBody body={row.body} watch={watch} />
          )}
          {hasError && (
            <p
              id={errorId}
              role="alert"
              className="flex min-w-0 items-start gap-1.5 text-caption wrap-anywhere text-destructive-text"
            >
              <span className="mt-0.5 shrink-0">
                <CircleAlert size="sm" />
              </span>
              <span>{row.error}</span>
            </p>
          )}
        </div>
        {hasTrailing && (
          <div className="flex min-h-control-sm shrink-0 items-center gap-2">
            {row.pending !== undefined && (
              <output className="inline-flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
                <SpinnerArc size="sm" />
                <span>{row.pending}</span>
              </output>
            )}
            {row.actionLabel !== undefined && (
              <RowActionButton
                attach={attach}
                label={row.actionLabel}
                ariaLabel={row.actionAriaLabel}
                description={description}
                expanded={row.actionExpanded}
                busy={busy}
                onFocus={onEnter}
                onBlur={onLeave}
                onClick={(event) => {
                  if (!busy) row.onAction?.(event)
                }}
              />
            )}
            {menu !== undefined && menuTrigger !== undefined && (
              <MenuParts
                align="end"
                trigger={menu.label}
                toolbarTrigger={menuTrigger}
                label={menu.label}
                open={busy ? false : menuOpen}
                onOpenChange={(next) => {
                  if (busy && next) return
                  setMenuOpen(next)
                  if (next) onEnter()
                }}
              >
                {menu.items.map(
                  ({ label, icon, tone = 'default', onSelect }) => (
                    <MenuItem
                      key={label}
                      icon={icon}
                      tone={tone}
                      onSelect={() => {
                        onSelect(menuButton)
                      }}
                    >
                      {label}
                    </MenuItem>
                  ),
                )}
              </MenuParts>
            )}
          </div>
        )}
      </div>
      {row.panel != null && row.panel !== false && (
        <div className="min-w-0 pt-2">{row.panel}</div>
      )}
    </li>
  )
}

// Rows with optional trailing action or menu, expandable body, inline busy/error feedback,
// and focus recovery on removal.
export function ActionList({
  label,
  title,
  level = 2,
  rows,
  empty,
  footer,
}: ActionListProps) {
  const [watch] = useState(watchMessages)
  const interactive = rows.some(
    (row) => row.actionLabel !== undefined || row.menu !== undefined,
  )
  const {
    list,
    empty: emptyRef,
    attach,
    enter,
    leave,
  } = useRowFocus(
    rows.map((row) => row.id),
    interactive,
  )
  const body =
    rows.length === 0 ? (
      <section
        ref={emptyRef}
        tabIndex={-1}
        aria-label={label}
        className="focus-visible:-outline-offset-2"
      >
        {typeof empty === 'string' ? (
          <p className="rounded-md border border-border bg-card px-4 py-3 text-body text-muted-foreground">
            {empty}
          </p>
        ) : (
          empty
        )}
      </section>
    ) : (
      <ul
        ref={list}
        tabIndex={-1}
        aria-label={label}
        data-action-list=""
        className={frame}
      >
        {rows.map((row, index) => (
          <ActionItem
            key={row.id}
            row={row}
            watch={watch}
            attach={attach(row.id)}
            onEnter={enter(row.id, index)}
            onLeave={leave(row.id)}
          />
        ))}
      </ul>
    )
  if (title === undefined && (footer === undefined || footer === false))
    return body
  return (
    <div className="flex flex-col gap-2">
      {title !== undefined && (
        <SectionTitle level={level}>{title}</SectionTitle>
      )}
      {body}
      {footer != null && footer !== false && (
        <div className="flex">{footer}</div>
      )}
    </div>
  )
}
