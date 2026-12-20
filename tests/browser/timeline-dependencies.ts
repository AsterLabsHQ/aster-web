import { expect, type Page, type Locator } from '@playwright/test'

type Reach = (page: Page, target: Locator) => Promise<void>

export function dependencyStory(
  storybook: string,
  theme: string,
  density: string,
  locale: string,
) {
  return (
    storybook +
    '/iframe.html?viewMode=story&embed=true&id=ui-timeline--dependencies&args=theme:' +
    theme +
    ';density:' +
    density +
    ';locale:' +
    locale
  )
}

function line(page: Page, from: number, to: number) {
  return page.locator(
    'path[data-dependency="link-' + String(from) + '-' + String(to) + '"]',
  )
}

function bar(page: Page, row: number) {
  return page.locator(
    '[data-timeline-row][data-index="' +
      String(row) +
      '"] [data-timeline-bar-face]',
  )
}

export async function prepareDependencies(
  page: Page,
  state: 'both' | 'ordinary' | 'hover',
  locale: string,
  reach: Reach,
) {
  await expect(line(page, 0, 1)).toBeVisible()
  await expect(line(page, 0, 1)).toHaveAttribute('data-critical')
  await page.mouse.move(0, 0)
  if (state === 'ordinary') {
    await page
      .getByRole('checkbox', {
        name: locale === 'en' ? 'Critical path' : '关键路径',
      })
      .click()
    await page.mouse.move(0, 0)
    await expect(line(page, 0, 1)).toHaveCSS('stroke-width', '1px')
  } else if (state === 'hover') {
    await reach(page, bar(page, 4))
    await expect(line(page, 3, 4)).toHaveAttribute('data-highlighted')
    await expect(page.getByRole('dialog')).toBeVisible()
  }
}

export async function aligned(
  page: Page,
  from: number,
  to: number,
  kind: 'fs' | 'ff' | 'sf' = 'fs',
  draft = false,
) {
  const edge = draft ? page.locator('[data-link-draft]') : line(page, from, to)
  await expect
    .poll(() =>
      edge.evaluate(
        (path, { rows, kind, draft }) => {
          if (!(path instanceof SVGPathElement)) throw Error('Missing path')
          const matrix = path.getScreenCTM()
          if (!matrix) throw Error('Detached path')
          const marker = Array.from(
            path.ownerSVGElement?.querySelectorAll('marker') ?? [],
          ).find(
            (node) =>
              path.getAttribute('marker-end') === 'url(#' + node.id + ')',
          )
          const polygon = marker?.querySelector('polygon')
          if (!marker || !polygon) throw Error('Missing arrowhead')
          const projection =
            polygon.points.getItem(1).x - marker.refX.baseVal.value
          return rows.every((row, index) => {
            const face = document.querySelector(
              '[data-timeline-row][data-index="' +
                String(row) +
                '"] [data-timeline-bar-face]',
            )
            if (!face) return false
            const paint =
              face.querySelector('[data-timeline-diamond] > span > span') ??
              face
            const handle = draft && index === 0
            const node = handle
              ? face
                  .closest('[data-timeline-bar]')
                  ?.querySelector('[data-link-handle] span')
              : paint
            if (!node) return false
            const rect = node.getBoundingClientRect()
            const right = index === 0 ? kind !== 'sf' : kind !== 'fs'
            const end = path.getPointAtLength(
              index === 0 ? 0 : path.getTotalLength(),
            )
            const tip =
              index === 0 ? end.x : end.x + (right ? -projection : projection)
            const shift =
              polygon.points.getItem(1).y - marker.refY.baseVal.value
            const tipY = index === 0 ? end.y : end.y + (right ? -shift : shift)
            const point = new DOMPoint(tip, tipY).matrixTransform(matrix)
            const x = handle
              ? rect.left + rect.width / 2
              : right
                ? rect.right
                : rect.left
            return (
              Math.abs(point.x - x) <= 1 &&
              Math.abs(point.y - rect.top - rect.height / 2) <=
                (index === 0 ? 1 : 0.01)
            )
          })
        },
        { rows: [from, to], kind, draft },
      ),
    )
    .toBe(true)
}

async function checkRowPaint(page: Page) {
  await expect
    .poll(() =>
      line(page, 0, 1).evaluate((path) => {
        if (!(path instanceof SVGPathElement)) return false
        const surface = document.querySelector<HTMLElement>(
          '[data-timeline-surface="0"]',
        )
        const row = document.querySelector<HTMLElement>(
          '[data-timeline-row][data-index="0"]',
        )
        const matrix = path.getScreenCTM()
        if (!surface || !row || !matrix) return false
        const rect = row.getBoundingClientRect()
        const painted = surface.getBoundingClientRect()
        if (
          rect.top !== painted.top ||
          rect.bottom !== painted.bottom ||
          rect.left !== painted.left ||
          rect.right !== painted.right
        )
          return false
        const face = getComputedStyle(surface)
        const cells = getComputedStyle(row)
        const transparent = getComputedStyle(path).backgroundColor
        if (
          cells.backgroundColor !== transparent ||
          cells.borderBottomColor !== transparent ||
          cells.borderBottomWidth !== face.borderBottomWidth ||
          face.backgroundColor === transparent ||
          face.borderBottomColor === transparent
        )
          return false
        const y = rect.bottom - parseFloat(face.borderBottomWidth) / 2
        // Find the vertical part of the route where it crosses the active row's divider.
        let lower = 0,
          upper = path.getTotalLength()
        while (upper - lower > 0.01) {
          const mid = (upper + lower) / 2
          if (path.getPointAtLength(mid).matrixTransform(matrix).y < y)
            lower = mid
          else upper = mid
        }
        const { x } = path.getPointAtLength(upper).matrixTransform(matrix)
        const before = document.elementsFromPoint(x, y)
        if (before.includes(path) || before.includes(surface)) return false
        try {
          path.style.pointerEvents = 'stroke'
          surface.style.pointerEvents = 'auto'
          const stack = document.elementsFromPoint(x, y)
          const stroke = stack.indexOf(path)
          return stroke >= 0 && stack.indexOf(surface) > stroke
        } finally {
          path.style.removeProperty('pointer-events')
          surface.style.removeProperty('pointer-events')
        }
      }),
    )
    .toBe(true)
}

export async function checkDependencies(
  page: Page,
  reach: Reach,
  settle: (scroller: Locator) => Promise<void>,
) {
  const pane = page.getByRole('grid', { name: 'Plan Gantt' })
  const scroller = page.getByTestId('timeline-scroll')
  const key = (key: string) => page.keyboard.press(key)
  const dialog = page.getByRole('dialog')
  const active = async (row: number) => {
    await expect(pane).toBeFocused()
    await expect(bar(page, row)).toBeInViewport()
    await expect
      .poll(() =>
        pane.evaluate((table, index) => {
          const cell = document.getElementById(
            table.getAttribute('aria-activedescendant') ?? '',
          )
          const view = table
            .closest('[data-timeline-scroll]')
            ?.getBoundingClientRect()
          const trigger = cell?.querySelector('[data-timeline-bar-face]')
          if (!trigger || !view) return false
          const box = trigger.getBoundingClientRect()
          return (
            cell?.closest('[data-index]')?.getAttribute('data-index') ===
              String(index) &&
            box.top >= view.top &&
            box.bottom <= view.bottom &&
            box.left >= view.left &&
            box.right <= view.right
          )
        }, row),
      )
      .toBe(true)
  }
  await expect(pane).toBeVisible()
  await expect(pane).toHaveAttribute('aria-rowcount', '10000')
  await aligned(page, 0, 1)
  await aligned(page, 1, 3)
  await aligned(page, 2, 3)
  await aligned(page, 3, 4)
  await aligned(page, 5, 6, 'ff')
  await aligned(page, 7, 6, 'sf')
  await aligned(page, 4, 5)
  const first = bar(page, 0)
  await expect(first).toHaveAttribute('data-critical')
  await expect(line(page, 4, 5)).toHaveCSS('stroke-dasharray', /4px,? 3px/)
  await reach(page, bar(page, 2))
  await expect(line(page, 0, 2)).toHaveAttribute('data-highlighted')
  await expect(line(page, 2, 3)).toHaveCSS('stroke-width', '2px')
  await expect(line(page, 0, 1)).toHaveCSS('opacity', '0.4')
  await expect(line(page, 0, 1)).not.toHaveAttribute('data-highlighted')
  await page.mouse.move(0, 0)
  await expect(dialog).toHaveCount(0)
  await pane.focus()
  await key('Control+Home')
  await active(0)
  await checkRowPaint(page)
  await expect(line(page, 0, 1)).toHaveAttribute('data-highlighted')
  await expect(line(page, 2, 3)).not.toHaveAttribute('data-highlighted')
  await reach(page, bar(page, 2))
  await expect(line(page, 0, 2)).toHaveAttribute('data-highlighted')
  await key('ArrowDown')
  await active(1)
  await expect(line(page, 1, 3)).toHaveAttribute('data-highlighted')
  await expect(line(page, 0, 2)).not.toHaveAttribute('data-highlighted')
  await key('Enter')
  await dialog.getByRole('button', { name: /Prepare the release plan/ }).click()
  await active(0)
  await expect(dialog).toHaveCount(0)
  const path = page.getByRole('checkbox', { name: 'Critical path' })
  await path.click()
  await expect(first).not.toHaveAttribute('data-critical')
  await expect(line(page, 0, 1)).toHaveCSS('stroke-width', '1px')
  await path.click()
  await expect(line(page, 0, 1)).toHaveCSS('stroke-width', '2px')
  const toggle = page.getByRole('checkbox', { name: 'Dependencies' })
  await toggle.click()
  await expect(page.locator('[data-dependency]')).toHaveCount(0)
  await toggle.click()
  await aligned(page, 0, 1)
  const width = () =>
    first.evaluate((node) => node.getBoundingClientRect().width)
  const dayWidth = await width()
  await page.getByRole('button', { name: 'Week', exact: true }).click()
  await expect.poll(width).toBeLessThan(dayWidth)
  await aligned(page, 0, 1)
  await aligned(page, 1, 3)
  const separator = page.getByRole('separator', {
    name: 'Resize Work items pane',
  })
  const left = () => first.evaluate((node) => node.getBoundingClientRect().left)
  const initial = await left()
  await separator.focus()
  await key('Shift+ArrowRight')
  await expect.poll(left).toBeGreaterThan(initial)
  await aligned(page, 0, 1)
  await settle(scroller)
  const target = bar(page, 8)
  await reach(page, target)
  await target.click()
  await dialog.getByRole('button', { name: /WEB-7001/ }).click()
  await expect(pane).not.toHaveAttribute('aria-activedescendant')
  // Rows arrive without a press, so focus stays in the pane.
  await page
    .getByRole('button', { name: 'Deliver reported window' })
    .dispatchEvent('click')
  await active(5000)
  await settle(scroller)
  await aligned(page, 5000, 5001)
  const middle = bar(page, 5000)
  const height = () =>
    middle.evaluate((node) => node.getBoundingClientRect().height)
  const before = await height()
  await page.getByRole('button', { name: 'Compact', exact: true }).click()
  await expect.poll(height).toBeLessThan(before)
  await settle(scroller)
  await aligned(page, 5000, 5001)
  await reach(page, middle)
  await middle.click()
  await expect(dialog.getByRole('button', { name: /WEB-7002/ })).toBeVisible()
}
