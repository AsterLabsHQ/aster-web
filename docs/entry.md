# Sign-in and invitations

These are the pages in front of the product. `@aster/identity` exports them, and the caller owns the requests. The shell connects them to the public API. Storybook (`Pages/Entry`) simulates a server that can refuse.

## Pages

- **`SignInPage`** takes the account and the password. With `organization`, the title names the organization that the address belongs to.
- **`InvitationPage`** shows who invites whom and takes a new password. The account is read-only, so a password manager saves it with the password.

```ts
type SignInFailure = 'rejected' | 'noOrganization' | 'limited' | 'failed'
type InvitationFailure = 'gone' | 'limited' | 'failed'

type SignInPageProps = {
  organization?: string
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
- **States of the session:** `unknown` shows that the page is loading, `anonymous` the sign-in page, and `locked` a page to check again. `locked` means that the server gave no usable answer, or that the page of a signed-in person is hidden. When the browser brings a page back, the shell checks the session again. A check that starts from `anonymous` stays `anonymous`, so the sign-in page keeps what was typed.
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

## Changing a password

`@aster/identity/password` exports `ChangePasswordDialog`, which the shell loads on demand when a member picks “Change password” in the account menu.

```ts
type PasswordChange = { currentPassword: string; newPassword: string }
type PasswordRefusal = 'rejected' | 'limited' | 'none' | 'failed'

type ChangePasswordDialogProps = {
  open: boolean
  login?: string
  returnFocus?: FormDialogProps['returnFocus']
  onClose(): void
  onChanged(): void
  onSubmit(change: PasswordChange): Promise<PasswordRefusal | undefined>
}
```

- **Password managers** receive the session's login in a hidden field with `autocomplete="username"` when the account has one. Only the current password (`autocomplete="current-password"`) and new password (`autocomplete="new-password"`) go in the request.
- **An active session and the current password** prove the change. On success the server replaces the member session. The app reads the new session and CSRF token before closing the dialog. An older session check cannot overwrite the new token.
- **Validation:** checks that the current password is not empty and the new password (`passwordFault`), and rejects a new password equal to the current one.
- **Submission and cleanup:** the dialog cannot be closed while sending, and secret fields become read-only and hidden. A refusal keeps both fields; `rejected` shows on the current password field and moves focus there, while other refusals explain what to do next in the dialog alert. Closing or succeeding clears both passwords from state immediately, returns focus to the account trigger, and the app announces with a toast that other devices were signed out. If the lazy part fails to load, the app shows a toast with a reload action and keeps the current page.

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
