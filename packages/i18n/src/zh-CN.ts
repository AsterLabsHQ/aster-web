import type en from './en'
import identity from './texts/identity/zh-CN.json'
import inbox from './texts/inbox/zh-CN.json'
import projectSettings from './texts/project-settings/zh-CN.json'
import search from './texts/search/zh-CN.json'
import shared from './texts/shared/zh-CN.json'
import spaces from './texts/spaces/zh-CN.json'
import web from './texts/web/zh-CN.json'
import workItems from './texts/work-items/zh-CN.json'

export default {
  ...identity,
  ...inbox,
  ...projectSettings,
  ...search,
  ...shared,
  ...spaces,
  ...web,
  ...workItems,
} satisfies Readonly<Record<keyof typeof en, string>>
