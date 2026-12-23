import { expect, type Locator } from '@playwright/test'

// An element that enters has no animation yet before its first frame,
// so an empty list of animations alone does not show that it has arrived.
export async function settled(target: Locator) {
  await expect
    .poll(() =>
      target.evaluate((el) => {
        for (let node: Element | null = el; node; node = node.parentElement)
          if (
            node.hasAttribute('data-starting-style') ||
            getComputedStyle(node).opacity !== '1' ||
            node.getAnimations().length > 0
          )
            return false
        return true
      }),
    )
    .toBe(true)
}
