# The inbox

`InboxPage` of `@aster/inbox` shows what happened that concerns the member who is signed in, at `/inbox`. It is the first entry of the rail, with the number of unread messages. The page reads the messages from the public API and only marks them as read.

## The messages

- **Newest first, below the day** of their last event: "Today", "Yesterday" and "Earlier", in the time zone of the person. `days.ts` sorts them. Events of the same item that follow each other closely arrive as one message, which says how many there were.
- **A row** names what happened, the rest of the message, who did it, the project, and whether the item is archived or in the recycle bin. An unread message has a dot in the primary color and a title in weight 500. The mark at the start is the avatar of the member, or a symbol for the kind of the message.
- **Who writes the texts.** The page words requests for access to a space, messages about agents and a sign-off that no longer counts, because their kind says it all. The server words the others, so those have the language of the server.
- **A press opens the item** in the drawer beside the list, with everything that the page of one item can do. The link leads to that page, for another tab. When the drawer closes, the focus goes back to the message. A message has no link if it is about no item, if the item is in the recycle bin or if the person cannot see its project.

## Reading

- Opening a message marks it as read. The button at the end of a row does the same without opening it, and it keeps the focus.
- "Mark all as read" also takes the messages that the page has not loaded. It goes on in steps of 100 towards the older ones, so what arrives meanwhile stays unread.
- The page says which version of a message the person saw. If something new happened meanwhile, the message stays unread, also when all of them are marked.
- The change shows at once. The cache keeps only what the server said, and what the person read lies above it. If the server refuses, that goes away again, a toast says so and the page reads the list again. A message that no longer exists is no failure.
- "Unread" shows only what is unread. What a person reads there stays until the next reading, so the rows do not jump away.

## New messages

The number of unread messages is read again every minute while the window is in front, and when a person comes back to it. If more are waiting than before, the open list is read again too. While readings are on their way the page counts itself and asks once after the last of them, even if the person has left the page.

## Verification

- **Unit tests:** the days of the messages, and how every kind of message is read from the public API.
- **Browser tests** of the app over a simulated server: the texts of every kind and the marks, the drawer and the way back, one message, several at once and all of them marked as read, a message with something new, readings that go on without the page, a failure, and a message that arrives while the page is open.
- **Story `UI/NoticeList`:** the rows with and without a link.
