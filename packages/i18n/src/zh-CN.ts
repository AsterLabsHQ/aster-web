import type en from './en'
import identity from './texts/identity/zh-CN.json'
import shared from './texts/shared/zh-CN.json'
import spaces from './texts/spaces/zh-CN.json'
import web from './texts/web/zh-CN.json'

export default {
  ...identity,
  ...shared,
  ...spaces,
  ...web,
} satisfies Readonly<Record<keyof typeof en, string>>
