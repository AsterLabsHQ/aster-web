# Sign-in, invitations and sessions

These are the pages in front of the product. `@aster/identity` exports them, and the caller owns the requests. The shell connects them to the public API. Storybook (`Pages/Entry`) simulates a server that can refuse.

## Pages

- **`SignInPage`** takes the account and the password. With `organization`, the title names the organization that the address belongs to. The shell can supply an expiry notice or a provider error code for this visit.
- **`InvitationPage`** shows who invites whom and takes a new password. The account is read-only, so a password manager saves it with the password.

```ts
type SignInFailure = 'rejected' | 'noOrganization' | 'limited' | 'failed'
type InvitationFailure = 'gone' | 'limited' | 'failed'

type SignInPageProps = {
  organization?: string
  notice?: string
  signInError?: string
  onSignIn(credentials: Credentials): Promise<SignInFailure | undefined>
}

type InvitationPageProps = {
  invitation: Invitation | 'loading' | InvitationFailure
  onRetry(): void
  onOpenSignIn(): void
  onSetPassword(password: string): Promise<InvitationFailure | undefined>
}
```

## Answers

- **`undefined`** means success. The form stays busy until the caller leaves the page, so nobody sends it twice.
- **`rejected`** covers the wrong password, an unknown or locked account and an account without an active membership. They all get the same message.
- **`noOrganization`** means the sign-in address belongs to no organization.
- **`gone`:** the invitation was used, replaced or has expired. The page changes to that state, also after the person sent the password.
- **`limited`:** too many attempts.
- **`failed`:** no usable answer. A promise that rejects counts as `failed`.

While the form is sent, the fields are read-only and the password is hidden. A refusal keeps both fields, says the reason in an alert above them and moves the focus to the password.

The pages keep their state while they are mounted. Give `InvitationPage` a new `key` for another invitation.

## In the shell

- **The address stays.** The routes of the product sit below one gate. Without a session the gate shows the sign-in page at the requested address, and afterwards the requested page. No address carries a target to return to.
- **Session states.** The gate shows loading for `unknown`, sign-in for `anonymous` and a retry page for `locked`. An inconclusive foreground check or a `pagehide` event on an authenticated page locks the session. Restoring a page from the browser's history cache triggers a fresh check. A check that starts from `anonymous` keeps the sign-in form mounted, preserving what the person typed.
- **Signed in** means that the server returned the session after the sign-in, not only that it accepted the password. The form stays busy until then.
- **Invitation link:** `/#password-setup=<token>`, exactly one value and no search. The shell takes the token out of the address before anything else and keeps it in memory. A reload forgets it, so the person opens the link again. Any other fragment leaves the address too, and the page says that the link is wrong.
- **Signing out** waits for the server. If that fails, the session stays open and the page says so. After a 403, the shell reads the session again, because another tab may have signed in and changed the token.

What the server refuses becomes a reason in `apps/web/src/server/access.ts`:

| Answer                          | Sign-in          | Invitation |
| ------------------------------- | ---------------- | ---------- |
| 401 `invalid_login_credentials` | `rejected`       | `failed`   |
| 401 `unauthenticated`           | `noOrganization` | `failed`   |
| 404                             | `failed`         | `gone`     |
| 429                             | `limited`        | `limited`  |
| anything else, or no answer     | `failed`         | `failed`   |

## Rules

- **Passwords:** at least 10 characters and at most 256 bytes in UTF-8, as on the server. The page checks a new password before it sends it. It sends the password of a sign-in as it is. It removes spaces around the account, also in the field.
- **One field for a new password.** The button in the field shows the text, so there is no second field to repeat it.
- **No links to sign-in methods that do not exist.** The page offers only the password.
- **Forgotten passwords:** an administrator sends a new invitation.
- **Secrets stay in the state of the form.** Do not write a password or the token of an invitation to the address, to storage or to a log.

## Session renewal

The transport keeps the session's `expiresAt`, `renewableUntil` and CSRF token in memory. The identity domain schedules renewal for the lifetime of that login, independently of which page is open. A foreground session check, including the check after changing a password, takes precedence over a scheduled request.

- **When to renew.** A visible page with activity in the last five minutes requests renewal when less than four hours remain. Opening the page or returning to the tab counts as activity. An idle page waits for more activity or the expiry check. A hidden tab cancels its timer and checks the deadline when it becomes visible.
- **Several tabs.** Under an exclusive browser lock, each waiting tab first reads `GET /open/v1/auth/session`. If another tab already extended the session, the new expiry determines the next check. Only a session still due for renewal gets a bodyless `POST /open/v1/auth/session:renew` with `X-CSRF-Token`. The server keeps the cookie and token unchanged and sets the expiry to eight hours from now, capped at `renewableUntil`, seven days after the password check.
- **Refusals.** A CSRF refusal triggers a fresh read before any further attempt. After a temporary failure, renewal waits at least a minute while the session remains valid and active. If the deadline passes and the server cannot confirm the session, the page locks and offers a retry.
- **End of a session.** During the final hour, the app warns the member to save their work if the session has reached its absolute limit or renewal failed. The warning clears after recovery. A 401 on the session read or renewal ends that login. The gate drops its caches and drafts and shows sign-in at the same address with an explanation about unsaved changes. A later login starts with its own state.

## Sessions and sign-in methods

Open [Personal settings](app-shell.md#personal-settings) and choose “Sign-in and security”. The lists belong to this member in this organization and refresh when the section reopens.

- **Signed-in devices.** “This device” comes first. Each row gives the sign-in and expiry times and names a recognized sign-in method. `listOwnSessions` supplies no browser, operating system, last-use time or location. A sign-in time describes when the session began.
- **Signing out elsewhere.** Confirm one other session or all others. Ending one can also end sessions opened through the same account sign-in, so the list refreshes. A 404 with `member_session_not_found` removes an already-ended session quietly. Use “Sign out” in the account menu for the current session.
- **Connecting a service.** The page matches the organization's active services with the member's links by connection ID. It keeps existing links visible when a service becomes inactive. “Connect” sends the connection ID and opens the unexpired HTTPS address returned by the server. A successful link returns to `/?connection=link`. A failure returns to `/?signInError=<code>`. The shell removes these parameters and shows a localized explanation for a failure without displaying the raw code.
- **Disconnecting a service.** After confirmation, the server decides whether another sign-in method remains. A 409 with `last_sign_in_method` keeps the link and explains how to proceed. A successful disconnect ends sessions opened by that service. The app checks the current session again before continuing.

## Changing a password

`@aster/identity/password` exports `ChangePasswordDialog`. The shell loads it when a member picks “Change password” under “Sign-in and security”. The action appears for a current session started with `password` or `password_setup`. The contract has no per-member password flag. A login name and the organization's password policy alone cannot establish that the member has a password.

```ts
type PasswordChange = { currentPassword: string; newPassword: string }
type PasswordRefusal = 'rejected' | 'limited' | 'none' | 'failed'

type ChangePasswordDialogProps = {
  open: boolean
  login?: string
  returnFocus?: FormDialogProps['returnFocus']
  onClosed?: FormDialogProps['onClosed']
  onClose(): void
  onChanged(): void
  onSubmit(change: PasswordChange): Promise<PasswordRefusal | undefined>
}
```

- **Password managers** receive the session's login in a hidden field with `autocomplete="username"` when the account has one. Only the current password (`autocomplete="current-password"`) and new password (`autocomplete="new-password"`) go in the request.
- **An active session and the current password** prove the change. On success the server replaces the member session. The app reads the new session and CSRF token before closing the dialog. An older session check cannot overwrite the new token.
- **Validation:** checks that the current password is not empty and the new password (`passwordFault`), and rejects a new password equal to the current one.
- **Submission and cleanup.** While sending, the dialog stays open and its secret fields become read-only and hidden. A refusal keeps both fields. `rejected` focuses the current password field and shows the error there. Other refusals appear in the dialog alert. Closing clears both passwords and returns focus to “Change password”. Success also refreshes the sessions list and announces that other devices were signed out. If the dialog fails to load, a toast offers to reload the page.

| Answer                          | Reason     |
| ------------------------------- | ---------- |
| 403 `invalid_current_password`  | `rejected` |
| 429 `login_temporarily_locked`  | `limited`  |
| 403 `account_password_required` | `none`     |
| anything else, or no answer     | `failed`   |

Personal accounts change their password in the account center. A 401 checks the session again through the shared guard, so an ended session leaves the frame for the sign-in page.

## Parts in `@aster/ui`

- **`EntryPage`:** the card with the brand mark, the title, an optional line of detail and a note. With `alert` it announces the title and the detail.
- **`EntryForm`:** a form with one alert and one submit button. `busyLabel` disables the button and keeps its focus.
- **`CredentialField`:** `kind` sets the name and the `autocomplete` value for password managers. `reveal` adds the button that shows the text. Without `onChange` the field is read-only. Both `EntryForm` and `FormDialog` share their busy state with `CredentialField`.
- **`KnownLogin`** gives a password manager the login of a form that does not ask for it. It is a hidden text field, because password managers skip `type="hidden"`.
- **`AccountMenu`:** accepts an optional `triggerRef` so dialogs opened from the menu return focus to the avatar button.
