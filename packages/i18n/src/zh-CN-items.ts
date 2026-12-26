import type en from './en-items'
import inbox from './texts/inbox/zh-CN.json'
import search from './texts/search/zh-CN.json'
import workItems from './texts/work-items/zh-CN.json'

export default {
  ...inbox,
  ...search,
  ...workItems,
} satisfies Readonly<Record<keyof typeof en, string>>
