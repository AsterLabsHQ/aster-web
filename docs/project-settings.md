# The settings of a project

`ProjectSettingsPage` of `@aster/project-settings` changes what a project tracks, at `/s/:spaceId/p/:projectId/settings`. Only the administrators of the project see the button that leads there. Somebody else who opens the address reads who can help.

## The draft

- **Nothing changes at once.** Every change goes to a draft on the server, which all administrators of the project share. The project goes on with what is published. `NoticeBar` says that the draft differs, and offers to publish it or to give it up. The page compares the two versions itself, because the server keeps a draft after its publication.
- **Everything else stays.** The configuration has parts that these pages do not show, such as workflows and roles. Its schema in `@aster/transport/definition` names only what the app reads and lets the rest through, and every change copies the object. So a save sends back what it did not know as it came.
- **Two people at once.** Each request names the version of the draft and that of the project. If one is outdated, the page reads the configuration again and says so. The dialog keeps what the person entered, and the next try applies it to the new version. A change is therefore a function of the current definition, never a finished one.
- **The project goes on.** Its version also counts changes that have nothing to do with the draft, such as those to its navigation. Before the preview the page saves such a draft again, so it builds on the version of today.

## Publishing

The server says what publishing would do: what is new, changed or removed, how many items use the types concerned, and what stops it. The answer has a hash, and publishing repeats it. If the effect has changed meanwhile, nothing is published. The dialog then shows the new one, and the person decides again. After the publication the app reads everything again, because every page of the project shows its types and fields.

`publish/texts.ts` words the reasons that a person can do something about. The others show their code.

## Fields

- **The list** has the kind of each field, the types that use it, and whether it is new or changed in the draft.
- **A new field** needs a name and a kind. The app makes its `id` and its `key`. Nobody types the key, though formulas and the public API show it.
- **The kind** stays once the field is published, because items may hold values.
- **Options** keep their `id`, so a new name reaches all items. Enter goes on to the next one, and empty ones are left out. The server refuses to publish without an option that items still use.
- **The types** that use a field also show it on the pages of their items. A type that starts to use it gets it at the end of its page. One that stops loses it in all of its forms. A type that keeps the field keeps its forms as they are: somebody may have left the field out of one on purpose.
- `fields/kinds.ts` holds everything these pages know about the kinds. Compound fields and formulas have parts that need an editor of their own, so nobody can make them here yet. They can get a new name, help text and types.

## Adding a section

A section is a folder in `domains/project-settings/src/`. It takes the settings and `save`, and changes the definition with plain functions like those in `fields/edit.ts`. It needs nothing for the draft, conflicts or the publication.

## Verification

- **Unit tests:** what counts as a change, and what happens to types and forms when a field is added, changed or removed.
- **Browser tests** of the app over a simulated server: a new field from the form to the publication, an effect that changed meanwhile, a draft that somebody else changed, a project that went on, reasons against publishing, removing a field, giving the draft up, and a person without the rights.
- **Stories `UI/NoticeBar` and `UI/FormGroup`:** the parts that the page is made of.
