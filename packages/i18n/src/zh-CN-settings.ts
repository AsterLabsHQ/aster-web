import type en from './en-settings'
import projectSettings from './texts/project-settings/zh-CN.json'

export default projectSettings satisfies Readonly<
  Record<keyof typeof en, string>
>
