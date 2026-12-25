// The texts of the parts that load when somebody goes there.
import inbox from './texts/inbox/en.json'
import projectSettings from './texts/project-settings/en.json'
import search from './texts/search/en.json'
import workItems from './texts/work-items/en.json'

export default {
  ...inbox,
  ...projectSettings,
  ...search,
  ...workItems,
}
