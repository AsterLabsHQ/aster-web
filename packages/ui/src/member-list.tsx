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
import { Avatar } from './avatar'
import { IconButtonControl } from './icon-button'
import { MenuParts, MenuRadioGroup, MenuRadioItem } from './menu'
import { SpinnerArc } from './spinner'
import { Tag } from './tag'

export type MemberRow<Role extends string> = {
  readonly id: string
  readonly name: string
  readonly role: Role
  readonly note?: string | undefined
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
        readonly roleLabel: (name: string) => string
        readonly removeLabel: (name: string) => string
        readonly onRoleChange: (id: string, role: Role) => void
        readonly onRemove: (id: string) => void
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
  attachRemove,
  onEnter,
  onLeave,
  onRemove,
}: {
  readonly member: MemberRow<Role>
  readonly roles: MemberListProps<Role>['roles']
  readonly edit: MemberListProps<Role>['edit']
  readonly attachRemove: (element: HTMLButtonElement | null) => void
  readonly onEnter: () => void
  readonly onLeave: () => void
  readonly onRemove: () => void
}) {
  const [open, setOpen] = useState(false)
  const errorId = useId()
  const busy = member.pending !== undefined
  const hasError = member.error !== undefined
  const currentRole =
    roles.find((option) => option.value === member.role)?.label ?? member.role
  const description = hasError ? errorId : undefined

  function toggle(next: boolean) {
    if (busy && next) return
    setOpen(next)
  }

  const roleLabel = edit ? edit.roleLabel(member.name) : undefined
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

  return (
    <li
      data-member-row=""
      data-pending={busy ? '' : undefined}
      className="flex min-h-control-xl items-start gap-3 px-4 py-2"
    >
      <span className="flex h-control-sm shrink-0 items-center">
        <Avatar memberId={member.id} name={member.name} size="md" decorative />
      </span>
      <div
        data-member-main=""
        className="grid min-w-0 flex-1 items-start gap-x-3 gap-y-1"
      >
        <div className="flex min-h-control-sm min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 text-body font-medium wrap-anywhere text-foreground">
            {member.name}
          </span>
          {member.note !== undefined && <Tag hue="gray">{member.note}</Tag>}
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
          {edit !== undefined &&
          roleLabel !== undefined &&
          roleTrigger !== undefined ? (
            <MenuParts
              wide
              align="end"
              trigger={roleLabel}
              toolbarTrigger={roleTrigger}
              label={roleLabel}
              open={busy ? false : open}
              onOpenChange={toggle}
            >
              <MenuRadioGroup label={roleLabel} value={member.role}>
                {roles.map((option) => (
                  <MenuRadioItem
                    key={option.value}
                    value={option.value}
                    description={option.description}
                    onSelect={() => {
                      if (!busy && option.value !== member.role)
                        edit.onRoleChange(member.id, option.value)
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
      {edit !== undefined && (
        <span
          data-member-remove=""
          className="flex h-control-sm shrink-0 items-center motion-safe:transition-opacity motion-safe:duration-fast"
        >
          <IconButtonControl
            attach={attachRemove}
            muted
            description={description}
            onFocus={onEnter}
            onBlur={onLeave}
            action={{
              icon: 'X',
              label: edit.removeLabel(member.name),
              disabled: busy,
              keepsFocus: true,
              onClick: onRemove,
            }}
          />
        </span>
      )}
    </li>
  )
}

// Members of a space or project, with role menu (APG menu button) and focus recovery on removal.
export function MemberList<Role extends string>({
  label,
  members,
  empty,
  roles,
  edit,
}: MemberListProps<Role>) {
  const { list, nobody, buttons, setFocused } = useMemberFocus(
    members,
    edit !== undefined,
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
          attachRemove={(element) => {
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
            edit?.onRemove(member.id)
          }}
        />
      ))}
    </ul>
  )
}
