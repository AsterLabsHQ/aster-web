# The settings of a project

`ProjectSettingsPage` of `@aster/project-settings` changes what a project tracks, at `/s/:spaceId/p/:projectId/settings`. Only the administrators of the project see the button that leads there. Somebody else who opens the address reads who can help. Each section is a tab, and the address names it with `?section=`.

## The draft

- **The project definition** has a draft on the server that all project administrators share. The project goes on with what is published. `NoticeBar` says that the draft differs, and offers to publish it or to give it up. The page compares the two versions itself, because the server keeps a draft after its publication.
- **Saving.** A dialog saves only what a person can change there. It puts those changes into the newest version of the part and keeps everything else as it is there. If somebody removed the part, the dialog says so and leaves it gone.
- **Two people at once.** Each request names the version of the draft and that of the project. If one is outdated, the page reads the configuration again and says so. The dialog keeps what the person entered for the next try.
- **The project goes on.** Its version also counts changes that have nothing to do with the draft, such as those to its navigation. Before the preview the page saves such a draft again, so it builds on the version of today.

## Publishing

The server says what publishing would do: what is new, changed or removed, how many items use the types concerned, and what stops it. The answer has a hash, and publishing repeats it. If the effect has changed meanwhile, nothing is published. The dialog then shows the new one, and the person decides again. After the publication the app reads everything again, because every page of the project shows its types and fields.

`publish/texts.ts` words the reasons that a person can do something about. The others show their code.

## Types

- **The list** says whether the items of a type stand on their own or belong to another item, how many fields they have, and whether people can make new ones.
- **A new type** needs a name. It uses the workflow that every project has until it gets one of its own. With several of its own, it says which one new items use. Its entry in the navigation of the project is not part of the draft.
- **Item or task** stays once the type is published, because items already stand somewhere.
- **Retiring** a type keeps its items. Removing it works only while there are none, and no entry in the navigation leads to it. Its forms and its relations go too.
- **Choosing the workflow** uses up to 40 ordered rules. Each names a workflow and requires a business line, one to eight field conditions, or both. Conditions use public yes or no fields and enabled single choices. A line appears by its name in the directory. The draft keeps its routing key, including keys that no longer have a name here. The first rule whose conditions all match wins. The default workflow comes last.
- **Concurrent changes** to the order or conditions can change the result. If two people change the rules, the dialog shows the latest draft alongside the local changes and asks which list to keep. An unrelated change keeps the latest rules and their metadata.
- **Its fields** are the same choice as the types of a field, seen from the other side. `bindings.ts` changes both, with the forms.

A type can be a **sprint type**. People then plan the items of other types into its items, see [sprints](sprints.md). The form offers the relations that give each item one sprint at most, and each type only once, in all sprint types together. Tasks and types with nodes cannot be sprints, and the switch says so. A relation that fills sprints cannot be removed, and its limit stays, until the type says something else.

## Fields

- **The list** has the kind of each field, the types that use it, and whether it is new or changed in the draft.
- **A new field** needs a name and a kind. The app makes its `id` and its `key`. Nobody types the key, though formulas and the public API show it.
- **The kind** stays once the field is published, because items may hold values.
- **Options** keep their `id`, so a new name reaches all items. Renaming or moving an option keeps its color, disabled flag and parent from the latest draft. Enter goes on to the next one, and empty ones are left out. The server refuses to publish without an option that items still use.
- **Colors** sit beside option and status names. The keyboard picker pairs each swatch with its name. “No color” removes the override. A conflicting edit shows the current colors. If another administrator changed the order or membership, reopen the list before saving.
- **Number formats** apply to numbers and numeric formulas. Pick zero to six decimal places or keep the digits as entered, group thousands, show a percentage or append a unit or currency of up to 16 characters. The example updates as you edit. These choices also apply to numbers and select options inside an existing compound field.
- **The types** that use a field also show it on the pages of their items. A type that starts to use it gets it at the end of its page. One that stops loses it in all of its forms. A type that keeps the field keeps its forms as they are: somebody may have left the field out of one on purpose.
- `fields/kinds.ts` holds everything these pages know about the kinds. Compound fields and formulas have parts that need an editor of their own, so nobody can make them here yet. They can get a new name, help text and types.

## Workflows

A workflow has statuses in an order, one of them for new items, and the ways from one status to another. Editing a status keeps its configured color until someone chooses another color or clears it. Several types can use the same one. A type without any uses the standard workflow of the server.

- **Moves** are free at first: every status can follow every other, also one that comes later. Whoever switches that off starts with all moves and takes some away. A move that stays keeps what the server knows about it, such as the form that it asks for.
- **Moves for some people only** name the roles of the item that may make them. The other moves are for everybody who can change the item. When the role of such a move is removed, the form asks for another one, so the move never opens to everybody by accident.
- **Before saving**, the form names a status that nothing leads to, and stops at 500 moves, because the server would refuse to publish both.
- **A new workflow** moves items by status or by nodes. That stays, because items already stand somewhere in it.
- **Items that exist** keep the workflow that they started with. The publish dialog offers to move the unfinished ones, and says how many move and how many stay because their status has no counterpart. The server moves them in the background.

`OrderedEditor` holds what the statuses share with the options of a field: adding, removing and moving entries, and where the focus goes.

### Nodes

The nodes of a workflow open below its row. `NodeFlow` draws them as people see them in an [item](work-items.md), so nobody has to learn a second picture. The card of the selected node says what it is and changes it.

- **A node after** another takes over its ways on. Ways with a condition stay with the node that decides them. **A node beside** another has the same nodes before and after it, so people work on both at the same time.
- **"Comes after"** offers only nodes that make no loop. **"Work can go back to"** offers what comes before the node.
- **Message before completion** holds up to 1,000 characters of plain text for a node that people finish. Once published, the message appears at the top of the dialog before someone completes the node. Line breaks stay in place. Clearing the message removes it. An untouched message follows the latest draft.
- **Owners** come from the roles of the item, are chosen for each item among people with a role, or can be anybody. The form offers the roles that every type of the workflow has.
- **Removing** a node joins what came before it with what came after. Two ways to the same node become one. A node stays if items could not go on without it or if removing it would lose a rule about its ways.
- **Duration and review** are set here for nodes with owners that keep their own settings. Duration can stay empty or be a whole number from 1 to 366 workdays. A milestone has only a due date, so making a node a milestone removes its duration.
- **A review** starts with “Passed” and “Not passed”. Owners choose from 2 to 10 conclusions in the order set here. Each has a distinct name of up to 40 characters and means passed, failed or neutral. At least one must mean passed or neutral. Changing a name keeps the conclusion on existing items. The form can skip comments, allow them or require them. If a failed review keeps the node open, the owners can confirm again.
- **The overall conclusion** is the confirming owner’s choice when one confirmation is enough. When all owners must confirm, the last owner decides unless an administrator chooses “By rules”. The dialog remembers the rules when you switch either setting back. Saving with either setting turned off drops the rules and “Otherwise”.
- **By rules** takes the first match from an ordered list of 1 to 10 rules. Each rule sets the result when owners choose any of the listed conclusions. It can require any owner, every owner, at least a percentage of owners or more than that percentage. Use whole percentages from 0 to 100, or up to 99 for “More than”. Choose a result for “Otherwise” in case no rule matches.
- **The starting rule** gives the review the first failed conclusion if anyone chooses it. Otherwise the first passing or neutral conclusion applies. Without a failed conclusion, the first conclusion applies if everyone chooses it and the second applies in all other cases.
- **Editing rules** lets you move or remove even rules created elsewhere, such as rules based on elements or a quorum. Their conditions and results stay as they came. If you remove a conclusion that a rule needs, the form names the rule by number or asks for a new “Otherwise” choice. Saving an unrelated edit keeps the latest review if another administrator changed it.
- **Ways on** can open every time, when a field has a certain value, after one or more conclusions of a review, or when no condition holds. A field can decide only if every item of the workflow has it and everybody can see it. Every item needs a way on. If a field, value, review or conclusion goes missing, the form names the way that needs another choice.

`nodes/graph.ts` holds the rules about nodes and ways and knows nothing of the page. After every change it takes out what lost its meaning, such as a way back to a node that is gone. The editor loads when somebody opens the nodes.

## Roles

A role says who somebody is for an item, such as its owner. Rights and nodes of a workflow can name it.

- **A type** has the roles that somebody gives it. An item of that type then has a place for each, for one person or for several.
- **Taking a role away** from a type also takes it from what a new item needs. Rights stay as they are: without the role, a field that only it could read would be open to everybody. The server refuses to publish until somebody changes the right, and the publish dialog says where.

## Relations

A relation says how items of two types belong together. Its two types can be the same one. The tab "Links" of an item offers the relations of its type, see [work items](work-items.md).

- **Both sides have a name**, because each item shows the relation from its own side: a story "blocks" another, which is "blocked by" it. The form shows a sentence with both names as soon as it can.
- **A limit** says how many items of the other type one item can have. The form offers any number or one. Another number from a template stays until somebody chooses again.
- **Parent and children** make a tree. A child has one parent, so the form asks for no limits then.
- **Removing** a relation, or giving it other types, works only while no items are linked by it. A type takes its relations along when it goes.
- **A category** that the server keeps for a relation stays as long as the second type does. The app cannot choose one yet.

## New items

Without a form of its own, a new item shows every field of its type. An administrator can choose instead what it asks for.

- **The form** starts with the fields that a new item shows now. People take fields out, put them in order, and say when each one is required: never, always, or when another field has a certain value.
- **A field that the type requires** stays in the new item form and is required in every form that includes it. The server computes formulas, so a new item never asks for them.
- **A condition** names a yes or no, or an option, of a field that is in the same form and that everybody can see. When that field or its value goes, the dialog asks to choose again.
- **When a field shows.** The menu beside a field has two more conditions, here and for [the page of an item](#item-page): show it only if, and make it read-only if. A computed field can only hide. `askedProblem` in `forms/asked.ts` finds what the server would refuse, such as fields that show each other in a circle, and names the field before anything is sent.
- **Roles** in the form need somebody before the item exists. See [work items](work-items.md).
- **Switching the form off** removes it. `forms/edit.ts` puts the form into the newest draft, and leaves out what the type lost in the meantime.

## Default values

Each type can give new items a different starting value for the same field. The list shows how many defaults each type has. Publishing a change leaves existing items as they are.

- **The dialog** offers text, Markdown source, links, numbers, percentages, single and multiple choices, tags, yes or no, dates and date ranges. Both “No” and zero count as values.
- **To remove a default**, empty the text, choose “No default” for yes or no, or clear the selection in the option or date picker. Even a required field can start empty. A separate “Clear” button appears below a compound default or a saved value that no longer fits, until you change it.
- **Numbers** use plain decimals. Trailing zeros are fine. If saving would round a number, the dialog asks for a change. Links get the same HTTP or HTTPS check as on a work item. The server makes the final check.
- **Members, attachments and formulas** have no defaults. A compound default set elsewhere can stay or be removed here.
- **Choices** must be available and have no suboptions. Disabling a parent also disables every option below it. Enter tags one per line, keeping spaces and commas inside a tag.
- **Removing an option** in Fields leaves any default that uses it in the draft. The publish preview names the type and field that need attention. Open Default values and change or clear the value. The dialog also flags any other value that no longer fits its field before saving.
- **Saving** changes only the defaults the person edited. Other defaults and the rules for each field, including whether it is required, come from the latest draft.

## Termination reasons

Under **Termination reasons**, edit a type to choose the reasons people see when they [terminate a work item](work-items.md). If at least one reason is enabled, they must choose one. With none enabled, the dialog only asks for an optional note.

- Add up to 30 reasons, including disabled ones. Give each a name of 1 to 120 characters. Enter adds another row. Use the grip or its menu to put the choices in order.
- Clear **Enabled** to stop offering a reason while keeping it on earlier items. Renaming or moving a reason keeps its ID. The editor saves only the reasons on the chosen type in the current draft.
- Reasons another administrator adds while the dialog is open stay at the end of the list and count toward the limit. Saving another change leaves removed reasons out.

## Step forms

An item can ask for something on its way: why it is closed, or which version it ships with. A step form says for one type which fields come up, and at which steps: a move from one status to another, or the end of a node. [Work items](work-items.md) shows it to the person who takes the step.

- **Several steps can ask for the same form.** Each step has room for one, so the dialog offers only those without another.
- **A workflow of several types** cannot ask for anything, because the server takes a form only from the one type that uses it. The dialog says so when no step is free.
- **A node that nobody finishes** has no form. One that shares its settings with others keeps what the server knows.
- **Removing** a form, or its type, takes it away from its steps in the same change.

`step-forms/steps.ts` treats moves and nodes alike, so the dialog does not know how a workflow is built.

## Item page

Without a page of its own, a type shows every field, one after the other. An administrator can choose what the page shows and where.

- **One list** holds the tabs, the groups and the fields, in the order in which people see them. A field belongs to the group above it, and a group to the tab above it. Whoever moves a line moves it on the page.
- **Without tabs and groups** the page shows the fields one after the other. A group without a tab goes into a tab "Details", because the server wants a tab around every group.
- **A page can have 12 tabs**, including the one for groups at the top. Each tab can have 24 groups. The dialog checks both limits again after a move or a removal.
- **A line that the server would refuse** stops the dialog, which names it: a field above the first group, an empty group or tab, or one without a name.
- **A tab with related items** stays where it is needed. The app cannot make one yet, so nobody can remove it here.
- **Fields can be required** here too, in the same way as for a new item.

`forms/` holds what the page and the form for a new item share: which field is required when, and how a type gets a form of its own. [Work items](work-items.md) shows the result.

## General

**General** holds what applies at once, without a draft: the name of the project and the access requests. The request to rename carries the name that the person saw. When somebody else was faster, the form shows the newer name, keeps what was typed, and a second press replaces it.

### Access requests

Administrators can let eligible members of the home space request access to the project. The switch takes effect immediately and leaves pending requests open. Project and home-space administrators decide those requests on the members page. The server checks the project name on save, so a rename requires another look before trying again.

## Access

Whoever can open a project sees its items, and whoever can change an item changes all of its fields. An administrator can make both narrower for each type.

- **The items** are for everybody in the project, or only for whoever takes part: the administrators, whoever made the item, its assignees, and everybody with a role in it.
- **Groups for a type** add a membership requirement to the choice above. A project member must belong to at least one of the selected active groups. Administrators keep access. For each existing visibility rule, you can also choose groups that its matching items require. The conditions and other requirements stay in place.
- **A field** can name roles and groups for reading and for editing. Either a matching role or membership in a matching active group satisfies that part. Editing also requires read access. Formula fields only have a read rule.
- **A role that is gone** stays in the limit as "Removed role". Without it the field would open to everybody. The server refuses to publish until somebody chooses again.
- **Choosing groups** works the same way in Access, Actions and Navigation. Each dialog reads the project’s available groups, including organization groups and groups of the home space. When two names match, their scope distinguishes them. Choose up to 80 per list. Inactive groups keep their names and a label. A missing one appears as “Removed group”. Both stay selected until explicitly removed and grant no access. On a draft conflict the editor applies only the group additions and removals you made to the latest list.
- **Fields that decide something**, such as when another one is required, have to be open to everybody. The dialogs offer no others.

`type-list.tsx` lists the types for this section, actions, termination reasons, new items, default values and the item page. Each says only which part of a type it is about.

## Actions

An administrator can say for each type who may make, change, batch-edit, move, archive, restore, delete, recover or export its items. A rule narrows or grants an action within the other rights of the project and of the item. Project administrators are always allowed.

- **Without a rule**, an action follows the usual rights of the project. Moving items to the recycle bin and recovering them from there are for project administrators only unless a rule grants them.
- **Certain people** names project editors, whoever made the item, its assignees, roles of the type or groups. For new items you can choose project editors and groups.
- **Team work time and team workload** are off until explicitly enabled for administrators or certain people.
- **A role that is gone** stays in the rule as "Removed role" until somebody chooses again, so it never drops out unseen.
- **Applications** in a rule stay in it while you edit its groups, people and roles.

## Automation

Open **Automation** in project settings. Rules use the published types, fields and workflows. Saving, switching a rule on or off, removing it and activating a template take effect immediately, independently of the project draft.

- **New rule** needs an installed application with editor access to this project and permission to read events and read and write items. Assigning people needs a separate grant. When no application can run a rule, organization administrators can follow **Manage applications** to [Organization](organization.md#applications) to install one and grant access. **Templates** shows the project’s presets. Choose one and an application to turn it on.
- **When** can be creation (including imports if selected), an edit, a change of status or assignees, or a node starting or finishing. An item can also reach a date, stay in a status or node, or belong to a scheduled collection.
- **Only if** compares the item with up to 20 conditions. Choose whether all or any must match.
- **Then** runs one to ten steps in order. Set fields, change status, set dates, assign people, create another item, send a notification or send a message to a channel. Each kind of message can appear once. Move a step with the grip, the keyboard or its menu. A skipped step leaves the others running. If a step fails, none of the changes take effect.
- **Send to a channel** offers the enabled channels of the project’s space. A [space administrator](app-shell.md) manages their addresses and signing secrets. A removed or disabled channel stays in the rule with a warning until you replace it or remove the step.
- **Runs** shows the newest results first. Open the item, inspect each step, or choose **Show rule** to read the version in effect at the time. Older receipts can lack step details.
- **A conflict** keeps your input and shows the latest saved rule. Reopen it to edit that version. Rules with settings the editor cannot represent stay read-only. You can still pause, resume or remove them. Resuming sends the complete saved definition with the revision you saw.

### Scheduled rules

- A date can be an item’s planned due date, a date field, or the planned start or due date of a node. Choose the local time and zone. Offset the date by up to 365 days in either direction. A reminder can repeat every 1–365 days until its stop conditions match.
- For elapsed time choose a nonterminal status or a workflow node and a duration of 1–525,600 minutes.
- A calendar repeats every 1–365 days, weeks or months from a start date, with an optional end date. Choose a weekday for weekly rules and a numbered day or the last day for monthly rules. A month without that numbered day is skipped. Summaries and results use the rule’s time zone.
- A collection needs 1–20 filters and conditions in total. Its filters cover status categories, statuses, active or other workflow nodes, and date windows relative to the run date. They use the automation contract, which differs from a saved view query. Scheduled events have no actor. Node assignees require explicitly selected eligible nodes. A status change must fit the workflow and the preceding status.
- A standalone calendar allows only a single metrics digest with no conditions. You can change the schedule of an existing digest. Its charts and recipients are kept exactly as saved. Creating and editing digests is outside this editor.
- **Try rule** checks the saved revision without changing items. Choose an item and an event from its history for an event rule, or just an item for a date or elapsed-time rule. A collection preview shows matching items and possible problems. A digest can show its next scheduled run. Save edits before trying them.

The section loads its own adapter, text catalog and the forms for the chosen events and actions. The registries in `automation/triggers.ts` and `automation/steps.ts` supply the wording, form, checks and conversions for each kind.

## Versions

Publishing makes a version that nobody can change. The section lists them, the newest first.

- **Its changes** are those since the version before. New kinds and actions appear by their server names until the app has text for them. The app asks for that one by itself, because the list may end above it.
- **Items that were to follow their workflow** do so in the background. The version says how far that is, and how many kept their workflow. If the server reports a new state, the page shows its code alongside the counts.
- **An earlier version** can become the draft. The dialog warns when that loses unpublished changes. Only publishing changes the project, so the preview shows what going back would do.

## Navigation

People find the items of a type through its entry. The entries are not part of the draft: a change applies to everybody at once, and the section says so.

- **A new type** gets no entry by itself. Once it is published, the section lists it under the types without one. Types that only exist in the draft are named, because the server takes entries only for published ones.
- **The version of the project** moves with every change. The app then reads the settings again, so the draft builds on the new version.
- **The order** shows at once. If the server refuses it, the old one comes back with the reason. An entry that somebody else added meanwhile stays, at the end.
- **Groups** can limit a visible entry to project administrators and members of any selected active group. This changes who sees the entry. Item permissions are separate.
- **The default view** belongs to the type. Choosing another type clears that view.

## Adding a section

A section is a folder in `domains/project-settings/src/` and an entry in one of the groups in `sections.ts`. `PageSections` draws the groups beside the section, or as one row above it when the page is narrow. Each section has its own address, so people can open it in another tab. `laterSection` there loads it when somebody opens it, so the page does not grow with each section; it also needs a line in `loaders` and in `tooling/budgets.json`. It gets the settings and `save`, and changes the definition with plain functions like those in `fields/edit.ts`. It needs nothing for the draft, conflicts, the address or the publication. One that lists parts of the definition, such as fields or types, gives `PartList` its look, its dialog and how to drop a part. The filter, the marks for what is new, and the removal come with it. Its dialog uses `PartDialog`, which brings the name, saving, refusals and the focus, and `TypeChoice` for the types that use the part.

Use `editOf` to find the part by ID when the save runs. Give it the list to search and a function that puts the changes into the part it finds. For a new part the function gets no previous value. If an existing part has gone, the edit returns `undefined` and nothing is sent.

Use `useOpening` for a dialog that can open again. Give `start` the value to edit and the button that should get focus back. Use the opening number as the dialog key so that a new opening starts fresh even while the previous one is closing.

## Verification

- Automation tests cover unchanged requests, calendars, collection filters, step restrictions, trial results and server refusals. `tests/browser/automation-schedule-flows.ts` covers local times, retained filters during a conflict, replacing an unavailable channel and editing a digest schedule. The pause and resume flow in `automation-flows.ts` also checks elapsed time.
- **Unit tests:** what counts as a change, what happens to types and forms when a field or a type changes, and how group permissions survive unavailable groups and concurrent edits.
- **Browser tests** of the app over a simulated server: a new field from the form to the publication, a type that is made, retired and removed, the section in the address, the navigation with its order, an effect that changed meanwhile, a draft that somebody else changed, a project that went on, reasons against publishing, removing a field, giving the draft up, and a person without the rights.
- **Stories `UI/NoticeBar`, `UI/FormGroup` and `UI/OrderedList`:** the parts that the page is made of.
