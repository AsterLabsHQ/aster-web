import { expect, type Page } from '@playwright/test'

export async function openedSheet(page: Page, subject: 'grid' | 'board') {
  const grid = subject === 'grid'
  const list = page.getByRole(grid ? 'grid' : 'listbox').first()
  if (!grid) await list.getByRole('option').first().click()
  await expect(list.locator('[aria-current="true"]')).toBeVisible()
  const item = list.locator('[data-index="1"]')
  await expect(item).toBeVisible()
  const lastColumn = grid ? await list.getAttribute('aria-colcount') : null
  if (grid && lastColumn === null) throw Error('Missing grid column count')
  await list.focus()
  const key = (name: string) => page.keyboard.press(name)
  await key('ArrowDown')
  const pictures: string[] = []

  // Only one item can be current and only one can have the pointer.
  // Rows vary open and selected, columns vary active and hovered.
  for (const opened of [false, true]) {
    if (opened) {
      if (grid) await key('ArrowRight')
      await key('Enter')
      if (grid) await key('ArrowLeft')
      await expect(item).toHaveAttribute('aria-current', 'true')
    }
    for (const selected of [false, true]) {
      if (selected) await key('Space')
      await expect(item).toHaveAttribute('aria-selected', String(selected))
      for (const active of [true, false]) {
        if (!active) await key('ArrowDown')
        if (grid) {
          await list.evaluate((el) => {
            el.scrollLeft = el.scrollWidth
          })
          await expect
            .poll(() => list.evaluate((el) => el.scrollLeft))
            .toBeGreaterThan(0)
          await expect(
            item.locator('[aria-colindex="' + String(lastColumn) + '"]'),
          ).toBeVisible()
        }
        const clip = await item.evaluate((el) => {
          const owner = el.closest('[aria-activedescendant]')
          if (!owner) throw Error('Missing list')
          const box = owner.getBoundingClientRect()
          const row = el.getBoundingClientRect()
          return {
            x: box.left + owner.clientLeft,
            y: row.top,
            width: owner.clientWidth,
            height: row.height,
          }
        })
        for (const hovered of [false, true]) {
          if (hovered) await page.mouse.move(clip.x + 8, clip.y + 8)
          else await page.mouse.move(0, 0)
          await expect
            .poll(() =>
              item.evaluate((el) => {
                const id = document.activeElement?.getAttribute(
                  'aria-activedescendant',
                )
                return [
                  el.getAttribute('aria-current') === 'true',
                  id != null && el.contains(document.getElementById(id)),
                  el.matches(':hover'),
                ]
              }),
            )
            .toEqual([opened, active, hovered])
          pictures.push((await page.screenshot({ clip })).toString('base64'))
        }
      }
      await key('ArrowUp')
    }
    await key('Space')
  }

  return pictureSheet(page, pictures)
}

export async function pictureSheet(
  page: Page,
  pictures: string[],
  columns = 4,
) {
  const size = await page.evaluate(
    async ({ captures, columns }) => {
      const sheet = document.createElement('div')
      sheet.id = 'opened-sheet'
      sheet.style.cssText =
        'display:grid;width:max-content;grid-template-columns:repeat(' +
        String(columns) +
        ',max-content)'
      await Promise.all(
        captures.map((capture) => {
          const image = new Image()
          image.src = 'data:image/png;base64,' + capture
          sheet.append(image)
          return image.decode()
        }),
      )
      document.body.prepend(sheet)
      return { width: sheet.offsetWidth, height: sheet.offsetHeight }
    },
    { captures: pictures, columns },
  )
  await page.setViewportSize(size)
  return page.locator('#opened-sheet')
}
