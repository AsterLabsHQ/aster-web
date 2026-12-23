import type { WindowAxis } from '@aster/grid'
import {
  AgentAvatar,
  Avatar,
  Skeleton,
  TimelineBarPart,
  TimelineLaneHeaderRow,
  TimelineRowPlaceholder,
  type TimelineClusterCardItem,
  type TimelineClusterCardPayload,
  type TimelineClusterOverlay,
} from '@aster/ui'
import { memo } from 'react'
import {
  barCellRect,
  barDomId,
  barWidthRef,
  isRectInSpan,
  itemCardPayload,
  positionRow,
  resolveBarTier,
  RowCells,
  tickRect,
  triggerDomId,
  type Span,
} from './bar-parts'
import type { LayoutBar, MountedLaneLayout, PositionedBar } from './bar-layout'
import {
  barSubLaneY,
  type CrowdedCluster,
  type MeasuredLaneMetrics,
} from './packing'
import type { HitGeometry } from './scale'
import type { TimelineLaneProps, TimelineRow } from './types'

function buildClusterOverlay(
  triggerId: string,
  width: number,
  payload: TimelineClusterCardPayload,
  accessibleName: string,
): TimelineClusterOverlay {
  return {
    triggerId,
    widthRef: barWidthRef(width),
    payload,
    accessibleName,
  }
}
function renderLaneSkeleton() {
  return (
    <>
      <Skeleton shape="text" size="sm" />
      <Skeleton shape="text" size="xs" />
    </>
  )
}

function renderLaneAvatarSkeleton() {
  return <Skeleton shape="circle" size="md" />
}

type LaneProps = {
  index: number
  active: boolean
  start: number
  height: number
  layout: MountedLaneLayout | undefined
}
export const LaneHeader = memo(function LaneHeader({
  index,
  active,
  start,
  height,
  layout,
  laneStatSeparator,
}: LaneProps & { laneStatSeparator: string }) {
  const avatar =
    layout === undefined ? (
      renderLaneAvatarSkeleton()
    ) : layout.row.header.agent === true ? (
      <AgentAvatar name={layout.row.header.name} size="md" decorative />
    ) : (
      <Avatar
        memberId={layout.row.header.memberId}
        name={layout.row.header.name}
        src={layout.row.header.src}
        size="md"
        decorative
      />
    )
  return (
    <TimelineLaneHeaderRow
      ref={positionRow(start, height)}
      index={index}
      active={active}
      busy={layout === undefined}
      avatar={avatar}
      name={layout?.row.header.name}
      stats={layout?.row.header.stats}
      statSeparator={laneStatSeparator}
      statsSummary={layout?.row.header.statsSummary}
      skeleton={renderLaneSkeleton()}
    />
  )
})

export const LaneRow = memo(function LaneRow({
  size,
  index,
  active,
  start,
  height,
  layout,
  prefix,
  measureElement,
  activeId,
  describedById,
  visibleSpan,
  laneMetrics,
  formatCount,
  formatClusterTitle,
  selectBar,
  selectCluster,
  openItem,
  barColor,
}: LaneProps & {
  size: TimelineRow['kind']
  prefix: string
  measureElement: WindowAxis['measureElement']
  activeId: string | undefined
  describedById: string | undefined
  visibleSpan: Span
  laneMetrics: MeasuredLaneMetrics
  formatCount: TimelineLaneProps['formatCount']
  formatClusterTitle: TimelineLaneProps['formatClusterTitle']
  selectBar: (index: number, bar: LayoutBar) => void
  selectCluster: (index: number, bar: LayoutBar) => void
  openItem: TimelineLaneProps['onOpen']
  barColor: TimelineLaneProps['barColor']
}) {
  const { barHeight } = laneMetrics
  function clusterTriggerDomId(row: number, clusterId: string) {
    return prefix + '-cluster-' + String(row) + '-' + clusterId
  }
  function buildClusterPayload(
    rowIndex: number,
    cluster: CrowdedCluster<PositionedBar>,
  ): TimelineClusterCardPayload {
    const closeLabel = cluster.members[0]?.bar.detail.closeLabel ?? ''
    const items: TimelineClusterCardItem[] = cluster.members.map((member) => ({
      id: member.bar.id,
      title: member.bar.title,
      schedule: member.bar.detail.schedule,
      type: member.bar.type,
      typeHue: member.bar.typeHue,
      getDetail: openItem ? undefined : () => itemCardPayload(member.bar),
      onSelect: () => {
        selectCluster(rowIndex, member)
        openItem?.(member.bar.id)
      },
    }))
    return {
      kind: 'cluster',
      title: formatClusterTitle(cluster.members.length),
      closeLabel,
      items,
    }
  }
  function renderLaneBars(rowIndex: number, layout: MountedLaneLayout) {
    if (visibleSpan === null) return <TimelineRowPlaceholder />
    const mounted = layout.positioned.filter((entry) => {
      const cluster = layout.clustersByMember.get(entry.bar.id)
      const rect: HitGeometry =
        cluster !== undefined
          ? { x: cluster.x, width: cluster.width }
          : entry.hit
      return isRectInSpan(rect, visibleSpan, activeId === entry.bar.id)
    })
    if (mounted.length === 0) return <TimelineRowPlaceholder />
    return mounted.map((entry) => {
      const { bar, lane, paint, hit, colIndex, milestone } = entry
      const isActive = activeId === bar.id
      const y = barSubLaneY(lane, laneMetrics)
      const cluster = layout.clustersByMember.get(bar.id)
      const leadCluster = layout.clustersByLead.get(bar.id)
      const tier = resolveBarTier(paint.width, barHeight, bar)
      const needsInnerPaint = milestone || tier === 'mark-only'
      const cellX = needsInnerPaint ? hit.x : paint.x
      const cellWidth = needsInnerPaint ? hit.width : paint.width
      function activate() {
        selectBar(rowIndex, {
          id: entry.id,
          bar,
          start: entry.start,
          end: entry.end,
        })
      }
      function open() {
        openItem?.(bar.id)
      }
      return (
        <TimelineBarPart
          key={bar.id}
          ref={barCellRect(cellX, y, cellWidth)}
          paintRef={
            needsInnerPaint ? tickRect(paint.x - cellX, paint.width) : undefined
          }
          id={barDomId(prefix, rowIndex, bar.id)}
          triggerId={triggerDomId(prefix, rowIndex, bar.id)}
          colIndex={colIndex}
          accessibleName={bar.accessibleName}
          describedById={isActive ? describedById : undefined}
          title={bar.title}
          type={bar.type}
          typeLabel={bar.typeLabel}
          typeHue={bar.typeHue}
          nodeLabel={bar.node?.label}
          nodeHue={bar.node?.hue}
          fill={barColor === 'status' ? bar.node?.hue : undefined}
          trailingCount={bar.trailingCount}
          formatCount={formatCount}
          tier={tier}
          milestone={milestone}
          dimmed={bar.dimmed === true}
          active={isActive}
          clustered={cluster !== undefined}
          clusterOverlay={
            leadCluster !== undefined
              ? buildClusterOverlay(
                  clusterTriggerDomId(rowIndex, leadCluster.id),
                  leadCluster.width,
                  buildClusterPayload(rowIndex, leadCluster),
                  formatClusterTitle(leadCluster.members.length),
                )
              : undefined
          }
          detail={cluster === undefined ? itemCardPayload(bar) : undefined}
          onActivate={activate}
          onOpen={openItem && open}
        />
      )
    })
  }
  return (
    <RowCells
      start={start}
      height={height}
      index={index}
      size={size}
      active={active}
      busy={!layout}
      label={layout?.row.header.name}
      measureElement={measureElement}
    >
      {layout ? renderLaneBars(index, layout) : undefined}
    </RowCells>
  )
})
