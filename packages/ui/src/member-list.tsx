import type { OptionHue } from '@aster/tokens'
import { ChevronDown, CircleAlert } from '@aster/ui/icons'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import {
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AgentAvatar, Avatar } from './avatar'
import { IconButtonControl, IconFace } from './icon-button'
import { MenuParts, MenuRadioGroup, MenuRadioItem } from './menu'
import { SpinnerArc } from './spinner'
import { Tag } from './tag'

export type MemberTag = {
  readonly label: string
  readonly hue: OptionHue
  readonly agent?: boolean | undefined
}

export type MemberRow<Role extends string> = {
  readonly id: string
  readonly name: string
  readonly agent?: boolean | undefined
  readonly detail?: string | undefined
  readonly role: Role
  readonly roleEditable?: boolean | undefined
  readonly note?: string | undefined
  readonly tags?: readonly MemberTag[] | undefined
  readonly menu?:
    | {
        readonly label: string
        readonly items: ReactNode
      }
    | undefined
  readonly pending?: string | undefined
  readonly error?: string | undefined
}

export type MemberListProps<Role extends string> = {
  readonly label: string
  readonly members: readonly MemberRow<Role>[]
  // Stands here when there is nobody to show.
  readonly empty: ReactNode
  readonly roles: readonly {
    readonly value: Role
    readonly label: string
    readonly description?: string | undefined
  }[]
  readonly edit?:
    | {
        readonly roleLabel?: ((name: string) => string) | undefined
        readonly removeLabel?: ((name: string) => string) | undefined
        readonly onRoleChange?: ((id: string, role: Role) => void) | undefined
        readonly onRemove?: ((id: string) => void) | undefined
      }
    | undefined
}

const frame =
  'overflow-hidden rounded-md border border-border bg-card text-card-foreground focus-visible:-outline-offset-2'

type FocusedRow = { readonly id: string; readonly index: number }

// Moves the focus on when the row that holds it goes, or cannot be changed any more.
function useMemberFocus<Role extends string>(
  members: readonly MemberRow<Role>[],
  editable: boolean,
) {
  const list = useRef<HTMLUListElement>(null)
  const nobody = useRef<HTMLElement>(null)
  const [buttons] = useState(() => new Map<string, HTMLButtonElement>())
  const [focused, setFocused] = useState<FocusedRow | null>(null)
  const [lost, setLost] = useState<{ readonly index: number } | null>(null)
  const current =
    focused !== null && editable
      ? members.findIndex((member) => member.id === focused.id)
      : -1
  if (focused !== null && current !== focused.index) {
    setFocused(current >= 0 ? { id: focused.id, index: current } : null)
    if (current < 0) setLost({ index: focused.index })
  }
  const restore = useEffectEvent((index: number) => {
    const next = members.at(Math.min(index, members.length - 1))
    const target = next === undefined ? undefined : buttons.get(next.id)
    ;(target ?? list.current ?? nobody.current)?.focus({ preventScroll: true })
  })
  useLayoutEffect(() => {
    if (lost !== null) restore(lost.index)
  }, [lost])
  return { list, nobody, buttons, setFocused }
}

function MemberItem<Role extends string>({
  member,
  roles,
  edit,
  reserveTrailing,
  attachAction,
  onEnter,
  onLeave,
  onRemove,
}: {
  readonly member: MemberRow<Role>
  readonly roles: MemberListProps<Role>['roles']
  readonly edit: MemberListProps<Role>['edit']
  readonly reserveTrailing: boolean
  readonly attachAction: (element: HTMLButtonElement | null) => void
  readonly onEnter: () => void
  readonly onLeave: () => void
  readonly onRemove: () => void
}) {
  const [roleOpen, setRoleOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const errorId = useId()
  const busy = member.pending !== undefined
  const hasError = member.error !== undefined
  const currentRole =
    roles.find((option) => option.value === member.role)?.label ?? member.role
  const description = hasError ? errorId : undefined

  function toggleRole(next: boolean) {
    if (busy && next) return
    setRoleOpen(next)
  }

  function toggleMenu(next: boolean) {
    if (busy && next) return
    setMenuOpen(next)
  }

  const roleLabel =
    member.roleEditable !== false && edit?.onRoleChange !== undefined
      ? edit.roleLabel?.(member.name)
      : undefined
  const roleTrigger =
    roleLabel !== undefined ? (
      <BaseMenu.Trigger
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-describedby={description}
        data-disabled={busy ? '' : undefined}
        onFocus={onEnter}
        onBlur={onLeave}
        className="inline-flex h-control-sm max-w-full cursor-pointer items-center gap-1 rounded-sm px-2 text-body text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-60 data-popup-open:bg-accent data-popup-open:text-foreground motion-safe:transition-colors motion-safe:duration-fast"
      >
        <span className="sr-only">{roleLabel}</span>
        <span className="min-w-0 truncate">{currentRole}</span>
        <span className="shrink-0">
          <ChevronDown size="sm" />
        </span>
      </BaseMenu.Trigger>
    ) : undefined

  const removeLabel =
    edit?.onRemove !== undefined ? edit.removeLabel?.(member.name) : undefined
  const menu = member.menu
  const menuTrigger =
    menu !== undefined ? (
      <BaseMenu.Trigger
        ref={attachAction}
        aria-label={menu.label}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-describedby={description}
        data-disabled={busy ? '' : undefined}
        onFocus={onEnter}
        onBlur={onLeave}
        className="group inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm data-disabled:cursor-not-allowed data-disabled:opacity-60"
      >
        <IconFace icon="Ellipsis" muted />
      </BaseMenu.Trigger>
    ) : undefined

  return (
    <li
      data-member-row=""
      data-pending={busy ? '' : undefined}
      className="flex min-h-control-xl items-start gap-3 px-4 py-2"
    >
      <span className="flex h-control-sm shrink-0 items-center">
        {member.agent === true ? (
          <AgentAvatar name={member.name} size="md" decorative />
        ) : (
          <Avatar
            memberId={member.id}
            name={member.name}
            size="md"
            decorative
          />
        )}
      </span>
      <div
        data-member-main=""
        className="grid min-w-0 flex-1 items-start gap-x-3 gap-y-1"
      >
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-h-control-sm min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 text-body font-medium wrap-anywhere text-foreground">
              {member.name}
            </span>
            {member.note !== undefined && <Tag hue="gray">{member.note}</Tag>}
            {member.tags?.map((tag) => (
              <Tag key={tag.label} hue={tag.hue} agent={tag.agent === true}>
                {tag.label}
              </Tag>
            ))}
          </div>
          {member.detail !== undefined && (
            <span className="min-w-0 text-caption wrap-anywhere text-muted-foreground">
              {member.detail}
            </span>
          )}
        </div>
        <div
          data-member-role=""
          className="flex min-h-control-sm min-w-0 flex-wrap items-center gap-2"
        >
          {member.pending !== undefined && (
            <output className="inline-flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
              <SpinnerArc size="sm" />
              <span>{member.pending}</span>
            </output>
          )}
          {edit?.onRoleChange !== undefined &&
          roleLabel !== undefined &&
          roleTrigger !== undefined ? (
            <MenuParts
              wide
              align="end"
              trigger={roleLabel}
              toolbarTrigger={roleTrigger}
              label={roleLabel}
              open={busy ? false : roleOpen}
              onOpenChange={toggleRole}
            >
              <MenuRadioGroup label={roleLabel} value={member.role}>
                {roles.map((option) => (
                  <MenuRadioItem
                    key={option.value}
                    value={option.value}
                    description={option.description}
                    onSelect={() => {
                      if (!busy && option.value !== member.role)
                        edit.onRoleChange?.(member.id, option.value)
                    }}
                  >
                    {option.label}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuParts>
          ) : (
            <span className="inline-flex min-h-control-sm items-center text-body text-muted-foreground">
              {currentRole}
            </span>
          )}
        </div>
        {hasError && (
          <p
            id={errorId}
            role="alert"
            className="flex min-w-0 items-start gap-1.5 text-caption wrap-anywhere text-destructive-text"
          >
            <span className="mt-0.5 shrink-0">
              <CircleAlert size="sm" />
            </span>
            <span>{member.error}</span>
          </p>
        )}
      </div>
      {removeLabel !== undefined ? (
        <span
          data-member-remove=""
          className="flex h-control-sm shrink-0 items-center motion-safe:transition-opacity motion-safe:duration-fast"
        >
          <IconButtonControl
            attach={attachAction}
            muted
            description={description}
            onFocus={onEnter}
            onBlur={onLeave}
            action={{
              icon: 'X',
              label: removeLabel,
              disabled: busy,
              keepsFocus: true,
              onClick: onRemove,
            }}
          />
        </span>
      ) : menu !== undefined && menuTrigger !== undefined ? (
        <span className="flex h-control-sm shrink-0 items-center">
          <MenuParts
            align="end"
            trigger={menu.label}
            toolbarTrigger={menuTrigger}
            label={menu.label}
            open={busy ? false : menuOpen}
            onOpenChange={toggleMenu}
          >
            {menu.items}
          </MenuParts>
        </span>
      ) : (
        reserveTrailing && (
          <span aria-hidden="true" className="size-control-sm shrink-0" />
        )
      )}
    </li>
  )
}

// Members of an organization, space, or project, with optional role menu (APG menu button),
// trailing actions, and focus recovery on removal.
export function MemberList<Role extends string>({
  label,
  members,
  empty,
  roles,
  edit,
}: MemberListProps<Role>) {
  const hasMenus = members.some((member) => member.menu !== undefined)
  const hasRemove =
    edit?.removeLabel !== undefined && edit.onRemove !== undefined
  const { list, nobody, buttons, setFocused } = useMemberFocus(
    members,
    edit !== undefined || hasMenus,
  )
  if (members.length === 0)
    return (
      <section
        ref={nobody}
        tabIndex={-1}
        aria-label={label}
        className="focus-visible:-outline-offset-2"
      >
        {empty}
      </section>
    )

  return (
    <ul
      ref={list}
      tabIndex={-1}
      aria-label={label}
      data-member-list=""
      className={frame}
    >
      {members.map((member, index) => (
        <MemberItem
          key={member.id}
          member={member}
          roles={roles}
          edit={edit}
          reserveTrailing={hasMenus && !hasRemove}
          attachAction={(element) => {
            if (element) buttons.set(member.id, element)
            else buttons.delete(member.id)
          }}
          onEnter={() => {
            setFocused({ id: member.id, index })
          }}
          onLeave={() => {
            setFocused((prev) => (prev?.id === member.id ? null : prev))
          }}
          onRemove={() => {
            edit?.onRemove?.(member.id)
          }}
        />
      ))}
    </ul>
  )
}
