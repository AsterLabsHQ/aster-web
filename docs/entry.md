# Sign-in and invitations

These are the pages in front of the product. `@aster/identity` exports them, and the caller owns the requests. The shell does not use them yet: its session has no adapter. Storybook (`Pages/Entry`) simulates a server that can refuse.

## Pages

- **`SignInPage`** takes the account and the password. With `organization`, the title names the organization that the address belongs to.
- **`InvitationPage`** shows who invites whom and takes a new password. The account is read-only, so a password manager saves it with the password.

```ts
type SignInFailure = 'rejected' | 'notMember' | 'limited' | 'failed'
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
- **`rejected`:** the account or the password is wrong. The page never says which one.
- **`notMember`:** the credentials are right, but the account has no active place in this organization.
- **`gone`:** the invitation was used, replaced or has expired. The page changes to that state, also after the person sent the password.
- **`limited`:** too many attempts.
- **`failed`:** no usable answer. A promise that rejects counts as `failed`.

While the form is sent, the fields are read-only and the password is hidden. A refusal keeps both fields, says the reason in an alert above them and moves the focus to the password.

The pages keep their state while they are mounted. Give `InvitationPage` a new `key` for another invitation.

## Rules

- **Passwords:** at least 10 characters and at most 256 bytes in UTF-8, as on the server. The page checks a new password before it sends it. It sends the password of a sign-in as it is. It removes spaces around the account, also in the field.
- **One field for a new password.** The button in the field shows the text, so there is no second field to repeat it.
- **No links to sign-in methods that do not exist.** The page offers only the password.
- **Forgotten passwords:** an administrator sends a new invitation.
- **Secrets stay in the state of the form.** Do not write a password or the token of an invitation to the address, to storage or to a log.

## Parts in `@aster/ui`

- **`EntryPage`:** the card with the brand mark, the title, an optional line of detail and a note. With `alert` it announces the title and the detail.
- **`EntryForm`:** a form with one alert and one submit button. `busyLabel` disables the button and keeps its focus.
- **`CredentialField`:** `kind` sets the name and the `autocomplete` value for password managers. `reveal` adds the button that shows the text. Without `onChange` the field is read-only.
