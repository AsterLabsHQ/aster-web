import { Check, ChevronDown, CircleAlert } from '@aster/ui/icons'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Avatar } from './avatar'
import { IconButtonControl } from './icon-button'
import { MenuParts, MenuRadioGroup } from './menu'
import { Skeleton } from './skeleton'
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

function createFocusTracker() {
  const buttons = new Map<string, HTMLButtonElement>()
  let focusedId: string | null = null
  let removed: { id: string; settled: boolean; wasPending: boolean } | null =
    null
  let prevIds: readonly string[] = []
  return {
    attach(id: string, element: HTMLButtonElement | null) {
      if (element) buttons.set(id, element)
      else buttons.delete(id)
    },
    enter(id: string) {
      focusedId = id
      if (removed && removed.id !== id) removed = null
    },
    leave(id: string) {
      if (focusedId === id) focusedId = null
      if (removed?.id === id && removed.settled) removed = null
    },
    remove(id: string) {
      // Keep the id until commit so focus moves cleanly to a neighbor or the list.
      removed = { id, settled: false, wasPending: false }
    },
    sync<Role extends string>(
      members: readonly MemberRow<Role>[],
      list: HTMLUListElement | null,
    ) {
      const currentIds = members.map((member) => member.id)
      const currentSet = new Set(currentIds)
      const lostId = removed?.id ?? focusedId

      if (lostId !== null && !currentSet.has(lostId)) {
        const lostIndex = prevIds.indexOf(lostId)
        let nextTarget: string | undefined
        if (lostIndex >= 0) {
          for (let i = lostIndex + 1; i < prevIds.length; i += 1) {
            const candidate = prevIds.at(i)
            if (candidate !== undefined && currentSet.has(candidate)) {
              nextTarget = candidate
              break
            }
          }
          if (nextTarget === undefined) {
            for (let i = lostIndex - 1; i >= 0; i -= 1) {
              const candidate = prevIds.at(i)
              if (candidate !== undefined && currentSet.has(candidate)) {
                nextTarget = candidate
                break
              }
            }
          }
        }
        const button =
          nextTarget === undefined ? undefined : buttons.get(nextTarget)
        if (button) button.focus({ preventScroll: true })
        else list?.focus({ preventScroll: true })
        removed = null
        focusedId = null
      } else if (removed !== null) {
        const row = members.find((member) => member.id === removed?.id)
        if (row) {
          if (row.pending !== undefined)
            removed = { id: removed.id, settled: true, wasPending: true }
          else if (removed.wasPending) removed = null
          else removed = { id: removed.id, settled: true, wasPending: false }
        }
      }
      prevIds = currentIds
    },
  }
}

function RoleOption({
  role,
  onSelect,
}: {
  readonly role: {
    readonly value: string
    readonly label: string
    readonly description?: string | undefined
  }
  readonly onSelect: () => void
}) {
  const nameId = useId()
  const descId = useId()
  const hasDescription = role.description !== undefined
  return (
    <BaseMenu.RadioItem
      value={role.value}
      label={role.label}
      closeOnClick
      aria-labelledby={hasDescription ? nameId : undefined}
      aria-describedby={hasDescription ? descId : undefined}
      onClick={onSelect}
      className="flex min-h-control-md cursor-pointer items-start gap-2 rounded-xs px-2 py-1.5 text-body text-popover-foreground select-none data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-accent"
    >
      <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center">
        <BaseMenu.RadioItemIndicator className="inline-flex items-center justify-center">
          <Check size="sm" />
        </BaseMenu.RadioItemIndicator>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span id={hasDescription ? nameId : undefined} className="min-w-0">
          {role.label}
        </span>
        {hasDescription && (
          <span id={descId} className="text-caption text-muted-foreground">
            {role.description}
          </span>
        )}
      </span>
    </BaseMenu.RadioItem>
  )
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

  function preventClick(
    event: Parameters<NonNullable<BaseMenu.Trigger.Props['onClick']>>[0],
  ) {
    if (busy) event.preventBaseUIHandler()
  }

  function preventKey(
    event: Parameters<NonNullable<BaseMenu.Trigger.Props['onKeyDown']>>[0],
  ) {
    if (
      busy &&
      (event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp')
    ) {
      event.preventDefault()
      event.preventBaseUIHandler()
    }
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
        onClick={preventClick}
        onKeyDown={preventKey}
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
                  <RoleOption
                    key={option.value}
                    role={option}
                    onSelect={() => {
                      if (!busy && option.value !== member.role)
                        edit.onRoleChange(member.id, option.value)
                    }}
                  />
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
            data-member-error=""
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
  roles,
  edit,
}: MemberListProps<Role>) {
  const listRef = useRef<HTMLUListElement>(null)
  const [focus] = useState(createFocusTracker)

  useLayoutEffect(() => {
    focus.sync(members, listRef.current)
  }, [members, focus])

  return (
    <ul
      ref={listRef}
      tabIndex={-1}
      aria-label={label}
      data-member-list=""
      className={frame}
    >
      {members.map((member) => (
        <MemberItem
          key={member.id}
          member={member}
          roles={roles}
          edit={edit}
          attachRemove={(element) => {
            focus.attach(member.id, element)
          }}
          onEnter={() => {
            focus.enter(member.id)
          }}
          onLeave={() => {
            focus.leave(member.id)
          }}
          onRemove={() => {
            focus.remove(member.id)
            edit?.onRemove(member.id)
          }}
        />
      ))}
    </ul>
  )
}

function SkeletonRow() {
  return (
    <div className="flex min-h-control-xl items-center gap-3 px-4 py-2">
      <Skeleton shape="circle" size="md" />
      <div className="w-40">
        <Skeleton shape="text" size="xs" />
      </div>
      <div className="ml-auto w-16">
        <Skeleton shape="text" size="xs" />
      </div>
    </div>
  )
}

export function MemberListSkeleton({ label }: { readonly label: string }) {
  return (
    <div>
      <output className="sr-only">{label}</output>
      <div aria-hidden="true" data-member-list="" className={frame}>
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </div>
    </div>
  )
}
