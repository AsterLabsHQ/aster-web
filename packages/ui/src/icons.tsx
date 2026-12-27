import {
  type LucideIcon,
  Inbox as LucideInbox,
  SquareCheck as LucideSquareCheck,
  LayoutGrid as LucideLayoutGrid,
  Bot as LucideBot,
  Zap as LucideZap,
  CircleHelp as LucideCircleHelp,
  Settings as LucideSettings,
  House as LucideHouse,
  CircleCheck as LucideCircleCheck,
  Copy as LucideCopy,
  Bug as LucideBug,
  RefreshCw as LucideRefreshCw,
  Bookmark as LucideBookmark,
  Flag as LucideFlag,
  ChartColumn as LucideChartColumn,
  FileText as LucideFileText,
  Pin as LucidePin,
  Pencil as LucidePencil,
  Check as LucideCheck,
  Funnel as LucideFunnel,
  ArrowUpDown as LucideArrowUpDown,
  Rows3 as LucideRows3,
  Search as LucideSearch,
  Table as LucideTable,
  SquareKanban as LucideSquareKanban,
  ChartGantt as LucideChartGantt,
  Ellipsis as LucideEllipsis,
  X as LucideX,
  Plus as LucidePlus,
  Link as LucideLink,
  Star as LucideStar,
  Maximize2 as LucideMaximize2,
  ChevronDown as LucideChevronDown,
  ChevronLeft as LucideChevronLeft,
  ChevronRight as LucideChevronRight,
  FoldHorizontal as LucideFoldHorizontal,
  ChevronsUpDown as LucideChevronsUpDown,
  Paperclip as LucidePaperclip,
  ArrowRight as LucideArrowRight,
  ArrowUp as LucideArrowUp,
  Calendar as LucideCalendar,
  Clock as LucideClock,
  Minus as LucideMinus,
  Pause as LucidePause,
  Ban as LucideBan,
  Archive as LucideArchive,
  Trash as LucideTrash,
  ListTodo as LucideListTodo,
  LogOut as LucideLogOut,
  CircleAlert as LucideCircleAlert,
  Eye as LucideEye,
  EyeOff as LucideEyeOff,
  TriangleAlert as LucideTriangleAlert,
  GripVertical as LucideGripVertical,
  User as LucideUser,
  Hash as LucideHash,
  Bold as LucideBold,
  Italic as LucideItalic,
  Strikethrough as LucideStrikethrough,
  Code as LucideCode,
  List as LucideList,
  ListOrdered as LucideListOrdered,
  TextQuote as LucideTextQuote,
  SquareCode as LucideSquareCode,
  Heading as LucideHeading,
  Building2 as LucideBuilding2,
  Film as LucideFilm,
  Image as LucideImage,
  Download as LucideDownload,
  GitBranch as LucideGitBranch,
  GitCommitHorizontal as LucideGitCommitHorizontal,
  GitPullRequest as LucideGitPullRequest,
  Layers as LucideLayers,
  Rocket as LucideRocket,
  Shapes as LucideShapes,
  Box as LucideBox,
  Clipboard as LucideClipboard,
  FolderKanban as LucideFolderKanban,
  Reply as LucideReply,
  SmilePlus as LucideSmilePlus,
  ThumbsUp as LucideThumbsUp,
  ThumbsDown as LucideThumbsDown,
  Heart as LucideHeart,
  Laugh as LucideLaugh,
  PartyPopper as LucidePartyPopper,
  Meh as LucideMeh,
} from 'lucide-react'

const pixels = { xs: 12, sm: 14, md: 16, lg: 18 }
export type IconProps = {
  size?: keyof typeof pixels
  'aria-label'?: string
}

function iconPixels(size: keyof typeof pixels) {
  return pixels[size]
}

function icon(Glyph: LucideIcon) {
  return function Icon({ size = 'md', 'aria-label': label }: IconProps) {
    const accessible = Boolean(label?.trim())
    return (
      <Glyph
        size={iconPixels(size)}
        strokeWidth={2}
        aria-hidden={accessible ? undefined : true}
        aria-label={accessible ? label : undefined}
        role={accessible ? 'img' : undefined}
      />
    )
  }
}

export const Inbox = icon(LucideInbox)
export const SquareCheck = icon(LucideSquareCheck)
export const LayoutGrid = icon(LucideLayoutGrid)
export const Bot = icon(LucideBot)
export const Zap = icon(LucideZap)
export const CircleHelp = icon(LucideCircleHelp)
export const Settings = icon(LucideSettings)
export const House = icon(LucideHouse)
export const CircleCheck = icon(LucideCircleCheck)
export const Copy = icon(LucideCopy)
export const Bug = icon(LucideBug)
export const RefreshCw = icon(LucideRefreshCw)
export const Bookmark = icon(LucideBookmark)
export const Flag = icon(LucideFlag)
export const ChartColumn = icon(LucideChartColumn)
export const FileText = icon(LucideFileText)
export const Pin = icon(LucidePin)
export const Pencil = icon(LucidePencil)
export const Check = icon(LucideCheck)
export const Funnel = icon(LucideFunnel)
export const ArrowUpDown = icon(LucideArrowUpDown)
export const Rows3 = icon(LucideRows3)
export const Search = icon(LucideSearch)
export const Table = icon(LucideTable)
export const SquareKanban = icon(LucideSquareKanban)
export const ChartGantt = icon(LucideChartGantt)
export const Ellipsis = icon(LucideEllipsis)
export const X = icon(LucideX)
export const Plus = icon(LucidePlus)
export const Link = icon(LucideLink)
export const Star = icon(LucideStar)
export const Maximize2 = icon(LucideMaximize2)
export const ChevronDown = icon(LucideChevronDown)
export const ChevronLeft = icon(LucideChevronLeft)
export const ChevronRight = icon(LucideChevronRight)
export const FoldHorizontal = icon(LucideFoldHorizontal)
export const ChevronsUpDown = icon(LucideChevronsUpDown)
export const Paperclip = icon(LucidePaperclip)
export const ArrowRight = icon(LucideArrowRight)
export const ArrowUp = icon(LucideArrowUp)
export const Calendar = icon(LucideCalendar)
export const Clock = icon(LucideClock)
export const Minus = icon(LucideMinus)
export const Pause = icon(LucidePause)
export const Ban = icon(LucideBan)
export const Archive = icon(LucideArchive)
export const Trash = icon(LucideTrash)
export const ListTodo = icon(LucideListTodo)
export const LogOut = icon(LucideLogOut)
export const CircleAlert = icon(LucideCircleAlert)
export const Eye = icon(LucideEye)
export const EyeOff = icon(LucideEyeOff)
export const TriangleAlert = icon(LucideTriangleAlert)
export const GripVertical = icon(LucideGripVertical)
export const User = icon(LucideUser)
export const Hash = icon(LucideHash)
export const Bold = icon(LucideBold)
export const Italic = icon(LucideItalic)
export const Strikethrough = icon(LucideStrikethrough)
export const Code = icon(LucideCode)
export const List = icon(LucideList)
export const ListOrdered = icon(LucideListOrdered)
export const TextQuote = icon(LucideTextQuote)
export const SquareCode = icon(LucideSquareCode)
export const Heading = icon(LucideHeading)
export const Building2 = icon(LucideBuilding2)
export const Film = icon(LucideFilm)
export const Image = icon(LucideImage)
export const Download = icon(LucideDownload)
export const GitBranch = icon(LucideGitBranch)
export const GitCommitHorizontal = icon(LucideGitCommitHorizontal)
export const GitPullRequest = icon(LucideGitPullRequest)
export const Layers = icon(LucideLayers)
export const Rocket = icon(LucideRocket)
export const Shapes = icon(LucideShapes)
export const Box = icon(LucideBox)
export const Clipboard = icon(LucideClipboard)
export const FolderKanban = icon(LucideFolderKanban)
export const Reply = icon(LucideReply)
export const SmilePlus = icon(LucideSmilePlus)
export const ThumbsUp = icon(LucideThumbsUp)
export const ThumbsDown = icon(LucideThumbsDown)
export const Heart = icon(LucideHeart)
export const Laugh = icon(LucideLaugh)
export const PartyPopper = icon(LucidePartyPopper)
export const Meh = icon(LucideMeh)

export type IconName =
  | 'Inbox'
  | 'SquareCheck'
  | 'LayoutGrid'
  | 'Bot'
  | 'Zap'
  | 'CircleHelp'
  | 'Settings'
  | 'House'
  | 'CircleCheck'
  | 'Copy'
  | 'Bug'
  | 'RefreshCw'
  | 'Bookmark'
  | 'Flag'
  | 'ChartColumn'
  | 'FileText'
  | 'Pin'
  | 'Pencil'
  | 'Check'
  | 'Funnel'
  | 'ArrowUpDown'
  | 'Rows3'
  | 'Search'
  | 'Table'
  | 'SquareKanban'
  | 'ChartGantt'
  | 'Ellipsis'
  | 'X'
  | 'Plus'
  | 'Link'
  | 'Star'
  | 'Maximize2'
  | 'ChevronDown'
  | 'ChevronLeft'
  | 'ChevronRight'
  | 'FoldHorizontal'
  | 'ChevronsUpDown'
  | 'Paperclip'
  | 'ArrowRight'
  | 'ArrowUp'
  | 'Calendar'
  | 'Clock'
  | 'Minus'
  | 'Pause'
  | 'Ban'
  | 'Archive'
  | 'Trash'
  | 'ListTodo'
  | 'CircleAlert'
  | 'Eye'
  | 'EyeOff'
  | 'TriangleAlert'
  | 'GripVertical'
  | 'User'
  | 'Hash'
  | 'Bold'
  | 'Italic'
  | 'Strikethrough'
  | 'Code'
  | 'List'
  | 'ListOrdered'
  | 'TextQuote'
  | 'SquareCode'
  | 'Heading'
  | 'Building2'
  | 'Film'
  | 'Image'
  | 'Download'
  | 'GitBranch'
  | 'GitCommitHorizontal'
  | 'GitPullRequest'
  | 'Layers'
  | 'Rocket'
  | 'Shapes'
  | 'Box'
  | 'Clipboard'
  | 'FolderKanban'
  | 'Reply'
  | 'SmilePlus'
  | 'ThumbsUp'
  | 'ThumbsDown'
  | 'Heart'
  | 'Laugh'
  | 'PartyPopper'
  | 'Meh'
  | 'LogOut'
