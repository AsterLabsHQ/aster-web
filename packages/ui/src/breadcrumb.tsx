import { Menu as BaseMenu } from '@base-ui/react/menu'
import { Button } from '@base-ui/react/button'
import { Tooltip } from '@base-ui/react/tooltip'
import { Ellipsis } from '@aster/ui/icons'
import { fitPath } from './breadcrumb-fit'
import { Probe } from './measured-list'
import { Menu, MenuItem } from './menu'
import { TooltipPortal } from './tooltip'
import { useMeasurements, useWidth } from './use-width'

type Place = {
  readonly id: string
  readonly text: string
  readonly onSelect?: () => void
}
export type BreadcrumbProps = {
  readonly label: string
  readonly more: string
  readonly items: readonly Place[]
}

function Slash() {
  return (
    <span
      aria-hidden="true"
      data-path-divider=""
      className="mx-3 shrink-0 text-faint-foreground"
    />
  )
}

function Ancestor({ item }: { item: Place }) {
  return (
    <li className="flex shrink-0 items-center">
      {item.onSelect ? (
        <Button
          data-path-action=""
          onClick={item.onSelect}
          className="h-control-sm cursor-pointer rounded-sm text-muted-foreground hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
        >
          {item.text}
        </Button>
      ) : (
        <span className="text-muted-foreground">{item.text}</span>
      )}
      <Slash />
    </li>
  )
}

export function Breadcrumb({ label, more, items }: BreadcrumbProps) {
  const { widths, report } = useMeasurements<number | null>()
  const frame = useWidth(null, report)
  const current = items.at(-1)
  if (!current) return null
  const ancestors = items.slice(0, -1)
  const available = widths.get(null)
  const menu = widths.get(-1)
  const title = widths.get(ancestors.length)
  const sizes = ancestors
    .map((_, index) => widths.get(index))
    .filter((w): w is number => w !== undefined)
  const fit =
    available !== undefined &&
    menu !== undefined &&
    title !== undefined &&
    sizes.length === ancestors.length
      ? fitPath(available, menu, sizes, title)
      : undefined
  const root = ancestors[0]
  const keepRoot = fit !== undefined && fit.hidden < ancestors.length
  const start = keepRoot ? 1 : 0
  const hidden = fit ? ancestors.slice(start, start + fit.hidden) : []
  return (
    <nav
      aria-label={label}
      ref={frame}
      className="relative h-control-sm min-w-0 text-body whitespace-nowrap"
    >
      <div
        aria-hidden="true"
        className="invisible absolute size-0 overflow-hidden"
      >
        <Probe slot={-1} report={report}>
          <span className="flex items-center">
            <Ellipsis size="sm" />
            <Slash />
          </span>
        </Probe>
        {ancestors.map((item, index) => (
          <Probe key={item.id} slot={index} report={report}>
            <span className="flex items-center">
              {item.text}
              <Slash />
            </span>
          </Probe>
        ))}
        <Probe slot={ancestors.length} report={report}>
          <span className="font-medium">{current.text}</span>
        </Probe>
      </div>
      {fit && (
        <ol className="flex h-full items-center">
          {keepRoot && root && <Ancestor item={root} />}
          {hidden.length > 0 && (
            <li className="flex shrink-0 items-center">
              <span
                data-path-menu=""
                className="relative flex items-center justify-center"
              >
                <span className="invisible">
                  <Ellipsis size="sm" />
                </span>
                <Menu
                  label={more}
                  trigger={{ iconOnly: true, icon: 'Ellipsis', label: more }}
                >
                  {hidden.map((item) =>
                    item.onSelect ? (
                      <MenuItem key={item.id} onSelect={item.onSelect}>
                        {item.text}
                      </MenuItem>
                    ) : (
                      <BaseMenu.Item
                        disabled
                        key={item.id}
                        className="flex min-h-control-md items-center px-2 text-body wrap-anywhere text-muted-foreground"
                      >
                        {item.text}
                      </BaseMenu.Item>
                    ),
                  )}
                </Menu>
              </span>
              <Slash />
            </li>
          )}
          {ancestors.slice(fit.hidden + 1).map((item) => (
            <Ancestor key={item.id} item={item} />
          ))}
          <li
            aria-current="page"
            className="min-w-0 font-medium text-foreground"
          >
            {fit.clipped ? (
              <Tooltip.Root>
                <Tooltip.Trigger
                  render={<span />}
                  tabIndex={0}
                  className="block truncate rounded-xs"
                >
                  {current.text}
                </Tooltip.Trigger>
                <TooltipPortal content={current.text} />
              </Tooltip.Root>
            ) : (
              current.text
            )}
          </li>
        </ol>
      )}
    </nav>
  )
}
