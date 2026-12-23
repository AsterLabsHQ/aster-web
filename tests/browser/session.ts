import type { Page } from '@playwright/test'

export const sessionPath = '/open/v1/auth/session'
export const member = {
  tenantId: 'north',
  memberId: 'maya',
  name: 'Maya Patel',
  tenantAdmin: false,
  expiresAt: '2027-01-01T00:00:00Z',
  csrfToken: 'token-of-maya',
}
export const invitation = {
  tenantName: 'Orbit Labs',
  memberName: 'Maya Patel',
  login: 'maya.patel',
  expiresAt: '2027-01-01T00:00:00Z',
}

export async function signedIn(page: Page) {
  await page.route(sessionPath, (route) => route.fulfill({ json: member }))
}
