import type { OptionHue } from '@aster/tokens'
import { Check, Clock } from '@aster/ui/icons'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  Fragment,
  useId,
  type MouseEvent,
  type RefObject,
  type ReactNode,
} from 'react'
import { CellAvatar, type GridPerson } from './cell-value'
import { SectionTitle } from './block'
import { button } from './controls'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { TooltipPortal } from './tooltip'

export type CardActionProps = {
  readonly label: string
  readonly onSelect: (event: MouseEvent<HTMLElement>) => void
  readonly pending?: string | undefined
  readonly unavailable?: string | undefined
}

export type NodeCardProps = {
  readonly name: string
  readonly level?: 2 | 3
  readonly state: { readonly text: string; readonly hue: OptionHue }
  readonly note?: string | undefined
  readonly blocked?: string | undefined
  readonly action?: CardActionProps | undefined
  readonly menu?: ReactNode
  readonly children?: ReactNode
}

export type NodeOwnersProps = {
  readonly owners: readonly {
    readonly id: string
    readonly person: GridPerson
    readonly confirmed?: string | undefined
  }[]
  readonly progress?: string | undefined
  readonly emptyText: string
}

export function CardAction({
  action,
  variant = 'primary',
  disabled: inactive = false,
}: {
  action: CardActionProps
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost'
  disabled?: boolean
}) {
  const { label, onSelect, pending, unavailable } = action
  const reason = useId()
  const busy = pending !== undefined
  const disabled = inactive || busy || unavailable !== undefined
  function select(event: MouseEvent<HTMLElement>) {
    event.currentTarget.focus({ preventScroll: true })
    onSelect(event)
  }
  return (
    <Tooltip.Root disabled={unavailable === undefined}>
      <Tooltip.Trigger
        type="button"
        data-node-action=""
        aria-label={pending ?? label}
        aria-disabled={disabled}
        aria-busy={busy}
        aria-describedby={unavailable === undefined ? undefined : reason}
        data-disabled={disabled ? '' : undefined}
        closeOnClick={false}
        onClick={disabled ? undefined : select}
        className={button({ size: 'sm', variant })}
      >
        <span className={busy ? 'invisible truncate' : 'truncate'}>
          {label}
        </span>
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Spinner size="sm" label={pending} />
          </span>
        )}
      </Tooltip.Trigger>
      {unavailable !== undefined && (
        <>
          <span className="hidden" id={reason}>
            {unavailable}
          </span>
          <TooltipPortal content={unavailable} />
        </>
      )}
    </Tooltip.Root>
  )
}

export function CardHeader({
  name,
  level = 2,
  state,
  action,
  menu,
  avatar,
  announceState = false,
  secondaryAction = false,
  agentHeader = false,
  id,
  target,
}: Pick<NodeCardProps, 'name' | 'level' | 'state' | 'action' | 'menu'> & {
  avatar?: ReactNode
  announceState?: boolean
  secondaryAction?: boolean
  agentHeader?: boolean
  id?: string
  target?: RefObject<HTMLHeadingElement | null>
}) {
  const trailing = (
    <>
      {action !== undefined &&
        (secondaryAction ? (
          <CardAction action={action} variant="secondary" />
        ) : (
          <CardAction action={action} />
        ))}
      {menu}
    </>
  )
  return (
    <div
      data-agent-header={agentHeader ? '' : undefined}
      className={
        agentHeader
          ? 'flex h-control-xl items-center gap-2'
          : 'flex min-h-control-xl flex-wrap items-center gap-2 py-1.5'
      }
    >
      {avatar}
      <div
        className={
          agentHeader
            ? 'flex min-w-0 grow items-center gap-2'
            : 'flex min-w-0 grow basis-48 items-center gap-2'
        }
      >
        <SectionTitle level={level} id={id} target={target}>
          <span className="block truncate">{name}</span>
        </SectionTitle>
        <span
          role={announceState ? 'status' : undefined}
          aria-atomic={announceState ? true : undefined}
          className="flex max-w-full shrink-0 grow"
        >
          <Tag hue={state.hue}>{state.text}</Tag>
        </span>
      </div>
      {agentHeader
        ? trailing
        : (action !== undefined || (menu != null && menu !== false)) && (
            <div className="flex max-w-full min-w-0 items-center gap-2">
              {trailing}
            </div>
          )}
    </div>
  )
}
export function NodeCard({
  name,
  level = 2,
  state,
  note,
  blocked,
  action,
  menu,
  children,
}: NodeCardProps) {
  return (
    <div className="min-w-0 rounded-md border border-border bg-card px-3 text-card-foreground">
      <CardHeader
        name={name}
        level={level}
        state={state}
        action={action}
        menu={menu}
      />
      {note !== undefined && (
        <p className="pb-2 text-caption wrap-anywhere text-muted-foreground">
          {note}
        </p>
      )}
      {blocked !== undefined && (
        <output className="flex items-center gap-1.5 pb-2 text-caption wrap-anywhere text-muted-foreground">
          <Clock size="sm" />
          {blocked}
        </output>
      )}
      {children != null && children !== false && (
        <div className="pb-3">{children}</div>
      )}
    </div>
  )
}

export function NodeOwners({ owners, progress, emptyText }: NodeOwnersProps) {
  return (
    <span className="flex flex-col gap-1 whitespace-pre-wrap">
      {progress !== undefined && (
        <span className="text-caption text-muted-foreground tabular-nums">
          {progress}
        </span>
      )}
      {owners.length === 0 ? (
        <span className="text-placeholder">{emptyText}</span>
      ) : (
        <ul data-node-owners="" className="flex flex-col gap-1">
          {owners.map(({ id, person, confirmed }) => (
            <Fragment key={id}>
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="flex min-w-0 items-center gap-1.5 wrap-anywhere">
                  <CellAvatar person={person} />
                  {person.name}
                </span>
                {confirmed !== undefined && (
                  <span className="flex items-center gap-1 text-caption wrap-anywhere text-muted-foreground">
                    <span className="text-success-text">
                      <Check size="sm" />
                    </span>
                    {confirmed}
                  </span>
                )}
              </li>
            </Fragment>
          ))}
        </ul>
      )}
    </span>
  )
}
