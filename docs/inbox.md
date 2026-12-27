# The inbox

`InboxPage` of `@aster/inbox` shows what happened that concerns the member who is signed in, at `/inbox`. It is the first entry of the rail, with the number of unread messages. The page reads the messages from the public API and only marks them as read.

## The messages

- **Newest first, below the day** of their last event: "Today", "Yesterday" and "Earlier", in the time zone of the person. `days.ts` sorts them. Events of the same item that follow each other closely arrive as one message, which says how many there were.
- **A row** names what happened, the rest of the message, who did it, the project, and whether the item is archived or in the recycle bin. An unread message has a dot in the primary color and a title in weight 500. The mark at the start is the avatar of the member, or a symbol for the kind of the message.
- **Who writes the texts.** `texts.ts` pairs each kind with its mark and sentence. The page uses the reader’s language for access requests, agents and sign-offs. For mentions, review issues, assignments, deadlines and changes to followed items, it uses the item title and code and the event data the reader can see. Status changes use names when available. Import results include created, failed and skipped rows. The server supplies the title for automation rules, metric digests and events without enough detail. Paragraphs and fields stay as received.
- **Deadlines** use the day the server gives for the space, even in another time zone. The server says whether the item or step is due soon or overdue. A step whose name is unavailable still appears as a step.
- **Access requests** take reviewers to Requests at the top of Members and applicants to the space or project. Project messages carry only the project ID, so their links work even when the project is missing from the sidebar. The destination checks access again.
- **An item message** opens the drawer beside the list, with everything that the page of one item can do. The link leads to that page, for another tab. When the drawer closes, the focus goes back to the message. An item has no link if it is in the recycle bin or if the person cannot see its project.

## Reading

- Opening a message marks it as read. The button at the end of a row does the same without opening it, and it keeps the focus.
- "Mark all as read" also takes the messages that the page has not loaded. It goes on in steps of 100 towards the older ones, so what arrives meanwhile stays unread.
- The page says which version of a message the person saw. If something new happened meanwhile, the message stays unread, also when all of them are marked.
- The change shows at once. The cache keeps only what the server said, and what the person read lies above it. If the server refuses, that goes away again, a toast says so and the page reads the list again. A message that no longer exists is no failure.
- "Unread" shows only what is unread. What a person reads there stays until the next reading, so the rows do not jump away.

## New messages

The number of unread messages is read again every minute while the window is in front, and when a person comes back to it. If more are waiting than before, the open list is read again too. While readings are on their way the page counts itself and asks once after the last of them, even if the person has left the page.

## Notification preferences

Personal settings loads `@aster/inbox/preferences` on demand. The web app supplies the signed-in member’s calls and visible projects. The inbox owns the kinds of messages and explains when each arrives.

- A switch changes future delivery. Earlier notifications stay in the inbox. Mentions, requests to join a space and agent questions always arrive. Muting a project also mutes its optional emails.
- Email can be off, sent after two unread minutes, or sent as a daily summary at a selected hour and time zone. An empty email filter includes every unmuted kind. The server checks access, sends at most 100 emails a day and sends none without a verified address. The masked address is display-only.
- Each change sends `expectedRevision`, including zero on the first save, and both mute lists. Editing email includes the complete filter and schedule. Other changes leave email settings on the server. New kinds have no names in this contract, so they stay in the lists without a switch. Clearing a picker preserves values outside its choices, including undisclosed project IDs.
- The pending choice appears only on this page. A confirmed save updates the session cache. A refusal removes the pending edit and explains why beside the control. The page reads again after a write and leaves any retry to the member.

## Verification

- **Unit tests** cover the days of the messages, every kind and followed event, both languages, undisclosed details and malformed dates.
- **Browser tests** of the app over a simulated server: the texts of every kind and the marks, the drawer and the way back, one message, several at once and all of them marked as read, a message with something new, readings that go on without the page, a failure, and a message that arrives while the page is open.
- **Story `UI/NoticeList`:** the rows with and without a link.
