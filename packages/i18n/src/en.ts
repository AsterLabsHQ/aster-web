// Every text of the product, in one part.
import identity from './texts/identity/en.json'
import inbox from './texts/inbox/en.json'
import projectSettings from './texts/project-settings/en.json'
import search from './texts/search/en.json'
import shared from './texts/shared/en.json'
import spaces from './texts/spaces/en.json'
import web from './texts/web/en.json'
import workItems from './texts/work-items/en.json'

export default {
  ...identity,
  ...inbox,
  ...projectSettings,
  ...search,
  ...shared,
  ...spaces,
  ...web,
  ...workItems,
}
