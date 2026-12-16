import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import axe from 'axe-core'
const fontRoot = 'node_modules/@fontsource/noto-sans-sc/'
const styles =
  readFileSync(fontRoot + '400.css', 'utf8').replaceAll('./files/', '/fonts/') +
  '\n body,button {font-family:"Noto Sans SC",sans-serif !important;}'
for (const dark of [false, true])
  for (const compact of [false, true])
    for (const locale of ['en', 'zh-CN']) {
      const pair = (dark === compact) === (locale === 'zh-CN')
      const id = [
        dark ? 'dark' : 'light',
        compact ? 'compact' : 'comfortable',
        locale,
      ].join('-')
      const smoke = id === 'dark-compact-zh-CN'
      test(
        id + (smoke ? ' @smoke' : ''),
        async ({ page, browserName }, info) => {
          expect(browserName).toBe(info.project.name)
          const record = (name: string) =>
            info.annotations.push({
              type: 'comparison',
              description: browserName + '/' + name + '-' + id + '.png',
            })
          await page.route('**/runtime-config.json', (route) =>
            route.fulfill({ json: { locale, deployment: 'cloud' } }),
          )
          await page.route('**/fonts/*', (r) =>
            r.fulfill({
              path: fontRoot + 'files/' + basename(r.request().url()),
            }),
          )
          await page.route('**/test-fonts.css', (route) =>
            route.fulfill({ contentType: 'text/css', body: styles }),
          )
          await page.goto('/')
          await page.addStyleTag({ url: '/test-fonts.css' })
          const trigger = page.getByRole('button', {
            name: locale === 'en' ? 'About Aster' : '关于 Aster',
          })
          if (dark) await page.getByTestId('theme').click()
          if (compact) await page.getByTestId('density').click()
          await expect(trigger).toHaveCSS('height', compact ? '32px' : '40px')
          const scope = page.locator('[data-theme]')
          await expect(scope).toHaveAttribute(
            'data-theme',
            dark ? 'dark' : 'light',
          )
          await expect(scope).toHaveAttribute(
            'data-density',
            compact ? 'compact' : 'comfortable',
          )
          await page.mouse.move(0, 0)
          const shots =
            info.project.name === 'chromium' || process.env.MATRIX === 'full'
          if (shots && (pair || process.env.MATRIX === 'full')) {
            await expect(page.getByRole('main')).toHaveScreenshot(
              'shell-' + id + '.png',
            )
            record('shell')
          }
          await trigger.click()
          const dialog = page.getByRole('dialog')
          await expect(dialog).toBeVisible()
          await expect(
            scope.locator('[data-overlay-host] [role=dialog]'),
          ).toHaveCount(1)
          await expect(dialog.getByRole('button')).toHaveCSS(
            'height',
            compact ? '32px' : '40px',
          )
          await page.mouse.move(0, 0)
          if (shots) {
            await expect(dialog).toHaveScreenshot('dialog-' + id + '.png')
            record('dialog')
          }
          if (smoke) {
            await page.route('**/test-axe.js', (route) =>
              route.fulfill({
                contentType: 'text/javascript',
                body: axe.source,
              }),
            )
            await page.addScriptTag({ url: '/test-axe.js' })
            const errors = await page.evaluate(async () =>
              (
                await (window as typeof window & { axe: typeof axe }).axe.run()
              ).violations.map((v) => v.id),
            )
            expect(errors).toEqual([])
          }
          await page.keyboard.press('Escape')
          await expect(dialog).toBeHidden()
          await expect(trigger).toBeFocused()
        },
      )
    }
