import { expect, type Page } from '@playwright/test'
import { serveInbox } from './inbox'
import { recordId } from './records'
import { member, spaces } from './session'

const request = {
  id: 'application',
  applicantMemberId: 'noor',
  applicantName: 'Noor Haddad',
  reason: 'Review the launch plan',
  createdAt: '2026-12-23T10:00:00Z',
  status: 'pending',
}
const projectRequest = { ...request, requestedRole: 'editor', revision: 7 }
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

async function ask(page: Page) {
  const path = '/open/v1/projects/launch'
  const mine = {
    ...projectRequest,
    applicantMemberId: member.memberId,
    applicantName: member.name,
  }
  const keys: (string | undefined)[] = []
  let pending = false
  let withdrawn = false
  await page.route(path + '/workspace', (route) =>
    route.fulfill({
      status: 404,
      json: { code: 'project_not_found', message: '' },
    }),
  )
  await page.route(path + '/access-availability', (route) =>
    route.fulfill({
      json: {
        projectName: 'Launch',
        member: false,
        canRequest: !pending,
        ...(pending && { pendingRequestId: mine.id }),
      },
    }),
  )
  await page.route(path + '/access-requests*', async (route) => {
    const sent = route.request()
    if (sent.method() === 'GET') {
      expect(new URL(sent.url()).searchParams.get('view')).toBe('mine')
      await route.fulfill({
        json: {
          items: withdrawn
            ? [{ ...mine, status: 'withdrawn', revision: 8 }]
            : [{ ...mine, id: 'earlier', status: 'rejected' }],
        },
      })
      return
    }
    keys.push(sent.headers()['idempotency-key'])
    expect(sent.headers()['x-csrf-token']).toBe(member.csrfToken)
    expect(sent.postDataJSON()).toEqual({
      requestedRole: 'editor',
      reason: mine.reason,
    })
    if (keys.length === 1) {
      await route.abort('failed')
      return
    }
    pending = true
    await route.fulfill({ status: 201, json: mine })
  })
  await page.route(path + '/access-requests/application', (route) =>
    route.fulfill({ json: mine }),
  )
  await page.route(path + '/access-requests/application:withdraw', (route) => {
    expect(route.request().postDataJSON()).toEqual({ expectedRevision: 7 })
    withdrawn = true
    pending = false
    return route.fulfill({
      json: { ...mine, status: 'withdrawn', revision: 8 },
    })
  })
  await page.goto('/s/design/p/launch/r/' + recordId)
  await expect(
    page.getByRole('heading', { name: 'Launch', level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Request rejected' }),
  ).toBeVisible()
  const role = page.getByRole('radiogroup', { name: 'Role' })
  await expect(role.getByRole('radio', { name: 'Viewer' })).toBeChecked()
  await role.getByRole('radio', { name: 'Editor' }).click()
  await page
    .getByRole('textbox', { name: 'Reason (optional)' })
    .fill(mine.reason)
  await button(page, 'Request access').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Something went wrong',
  )
  await expect(
    page.getByRole('textbox', { name: 'Reason (optional)' }),
  ).toHaveValue(mine.reason)
  await button(page, 'Request access').click()
  await expect(page.getByText(/Waiting since/)).toBeVisible()
  expect(keys[0]).toBeTruthy()
  expect(keys).toEqual([keys[0], keys[0]])
  await page.goto('/s/design/p/launch')
  await button(page, 'Withdraw').click()
  await expect(button(page, 'Request access')).toBeVisible()
  expect(withdrawn).toBe(true)
}

async function joinSpace(page: Page) {
  const path = '/open/v1/spaces/launch'
  const launch = { id: 'launch', name: 'Launch', role: 'member' }
  let joined = false
  const mine = {
    ...request,
    applicantName: member.name,
    applicantMemberId: member.memberId,
  }
  await page.route('/open/v1/spaces', (route) =>
    route.fulfill({ json: { items: joined ? [...spaces, launch] : spaces } }),
  )
  await page.route(path + '/access-availability', (route) =>
    route.fulfill({
      json: { spaceName: launch.name, member: joined, canRequest: !joined },
    }),
  )
  await page.route(path + '/access-requests*', (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { items: [] } })
    expect(route.request().postDataJSON()).toEqual({ reason: mine.reason })
    expect(route.request().headers()['idempotency-key']).toBeTruthy()
    return route.fulfill({ status: 201, json: mine })
  })
  await page.goto('/s/launch')
  await button(page, 'Request access').click()
  const reason = page.getByRole('textbox', { name: 'Reason', exact: true })
  await expect(reason).toBeFocused()
  await expect(reason).toHaveAccessibleDescription(
    'Enter a reason for requesting access.',
  )
  await reason.fill(mine.reason)
  await button(page, 'Request access').click()
  await expect(page.getByText(/Waiting since/)).toBeVisible()
  await expect(button(page, 'Withdraw')).toHaveCount(0)
  joined = true
  await button(page, 'Check status').click()
  await expect(
    page.getByRole('heading', { name: 'No projects yet' }),
  ).toBeVisible()
  await expect(page).toHaveURL('/s/launch')
}

async function hidden(page: Page) {
  const calls: string[] = []
  await page.route('/open/v1/spaces/secret/**', (route) => {
    calls.push(new URL(route.request().url()).pathname)
    return route.fulfill({
      status: 404,
      json: { code: 'space_access_request_unavailable', message: '' },
    })
  })
  await page.goto('/s/secret')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Space not available',
  )
  await expect(main.getByText('This page isn’t available')).toBeVisible()
  await expect(
    main.getByText('It doesn’t exist, or you don’t have access to it.'),
  ).toBeVisible()
  await expect(button(page, 'Request access')).toHaveCount(0)
  expect(calls).toEqual(['/open/v1/spaces/secret/access-availability'])
}

async function review(page: Page, path: string, row: typeof request) {
  let decided = false
  await page.route(path + '/members', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: member.memberId,
            name: member.name,
            role: 'admin',
            kind: 'human',
            disabled: false,
          },
          ...(decided
            ? [
                {
                  id: row.applicantMemberId,
                  name: row.applicantName,
                  role: 'requestedRole' in row ? 'viewer' : 'member',
                  kind: 'human',
                  disabled: false,
                },
              ]
            : []),
        ],
      },
    }),
  )
  await page.route(path + '/access-requests*', (route) => {
    expect(new URL(route.request().url()).searchParams.get('view')).toBe(
      'review',
    )
    return route.fulfill({ json: { items: decided ? [] : [row] } })
  })
  return () => {
    decided = true
  }
}

async function approve(page: Page) {
  const path = '/open/v1/projects/apollo'
  const decided = await review(page, path, projectRequest)
  await page.route(path + '/access-requests/application:decide', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      decision: 'approve',
      expectedRevision: 7,
      grantedRole: 'viewer',
    })
    decided()
    return route.fulfill({
      json: {
        ...projectRequest,
        status: 'approved',
        grantedRole: 'viewer',
        revision: 8,
      },
    })
  })
  const inbox = await serveInbox(page, [
    {
      id: '01981f3e-0000-7d3a-9c41-000000000048',
      kind: 'project_access_review',
      projectId: 'apollo',
      requestId: projectRequest.id,
      status: projectRequest.status,
      actionable: true,
      triggerActor: {
        kind: 'member',
        id: request.applicantMemberId,
        name: request.applicantName,
      },
      createdAt: request.createdAt,
      latestAt: request.createdAt,
      mergeCount: 1,
    },
  ])
  await page.goto('/inbox')
  await page
    .getByRole('link', { name: /Noor Haddad asks for access to Apollo/ })
    .click()
  await expect(page).toHaveURL('/p/apollo/members')
  await expect.poll(() => inbox.marked.length).toBe(1)
  await expect(page.getByText(request.reason)).toBeVisible()
  const grant = page.getByRole('radiogroup', { name: 'Grant role' })
  await expect(grant.getByRole('radio', { name: 'Editor' })).toBeChecked()
  await grant.getByRole('radio', { name: 'Viewer' }).click()
  await button(page, 'Approve').click()
  await expect(page.getByText(request.reason)).toHaveCount(0)
  await expect(
    page
      .getByRole('list', { name: 'Members', exact: true })
      .getByRole('listitem')
      .filter({ hasText: request.applicantName }),
  ).toContainText('Viewer')
}

async function conflict(page: Page) {
  const path = '/open/v1/spaces/design'
  const decided = await review(page, path, request)
  let reread = false
  await page.route(path + '/access-requests/application:decide', (route) => {
    expect(route.request().postDataJSON()).toEqual({ decision: 'reject' })
    decided()
    return route.fulfill({
      status: 409,
      json: { code: 'space_access_request_decision_conflict', message: '' },
    })
  })
  await page.route(path + '/access-requests/application', (route) => {
    reread = true
    return route.fulfill({ json: { ...request, status: 'approved' } })
  })
  await page.goto('/s/design/members')
  await button(page, 'Reject').click()
  await page
    .getByRole('alertdialog', { name: 'Reject request from Noor Haddad?' })
    .getByRole('button', { name: 'Reject', exact: true })
    .click()
  await expect(
    page.getByText('Someone else decided this request first.'),
  ).toBeVisible()
  await expect(page.getByText(request.reason)).toHaveCount(0)
  expect(reread).toBe(true)
}

export const accessFlows = [
  ['a project applicant asks and withdraws', 'editor', ask],
  ['a space opens after an approver admits the applicant', 'editor', joinSpace],
  ['a hidden space discloses nothing', 'editor', hidden],
  ['a project administrator grants another role', 'admin', approve],
  ['a reviewer sees that another person decided first', 'admin', conflict],
] as const
