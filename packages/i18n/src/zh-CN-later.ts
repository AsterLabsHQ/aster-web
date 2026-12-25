import type en from './en-later'
import inbox from './texts/inbox/zh-CN.json'
import projectSettings from './texts/project-settings/zh-CN.json'
import search from './texts/search/zh-CN.json'
import workItems from './texts/work-items/zh-CN.json'

export default {
  ...inbox,
  ...projectSettings,
  ...search,
  ...workItems,
} satisfies Readonly<Record<keyof typeof en, string>>
