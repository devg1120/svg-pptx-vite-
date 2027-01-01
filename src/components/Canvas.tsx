import { createEffect, onSettled, createSignal, Show } from 'solid-js'
import type { EditorStore } from '../state/editorStore'

import {
  type PortSide,
  type ConnectorEndpoint,
  getNodePortsList,
  findNearestPort,
  computeConnectorPoints,
  resolveConnectorRoutePoints,
  buildConnectorCommands,
} from '../core/connectorRouting'

import { buildContainerResizeOps } from '../core/containerPresets'


const SVG_NS = 'http://www.w3.org/2000/svg'

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

const HANDLE_CURSORS: Record<HandleDir, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
}

const isLightHex = (hex: string) => {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return false
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 200
}

export default function Canvas(props: { store: EditorStore }) {
  let scrollContainer!: HTMLDivElement
  let slideSurface!: HTMLDivElement

  const [zoomScale, setZoomScale] = createSignal(1)
  // 頂点（可動点）編集中のパスID
  const [editingVertexId, setEditingVertexId] = createSignal<string | null>(null)

  const [editingText, setEditingText] = createSignal<{
    id: string
    value: string
    left: number
    top: number
    width: number
    height: number
    fontSize: number
    fontFamily: string
    fontWeight: number
    fontStyle: string
    color: string
    anchor: 'start' | 'middle' | 'end'
  } | null>(null)

  let inlineInputRef: HTMLInputElement | undefined

  let svgRoot: SVGSVGElement | null = null
  let overlayGroup: SVGGElement | null = null
  const elementMap = new Map<string, SVGGraphicsElement>()
  const boxMap = new Map<string, { x: number; y: number; width: number; height: number }>()

  let latestState = {
    scene: null as any,
    zoom: 'fit',
    selectedIds: new Set<string>(),
    editingVertexId: null as string | null,
    connectorMode: null as 'straight' | 'elbow' | 'curved' | null,
    nodePortCounts: {} as Record<string, number>,
    connectors: {} as Record<string, any>,
  }

  let gesture: {
    mode:
      'translate' | 'scale' | 'rotate' | 'vertex' | 'marquee' | 'connect' | 'reconnect' | 'waypoint'
    handleDir?: HandleDir
    pointerId: number
    start: DOMPoint
    current: DOMPoint
    clientX: number
    clientY: number
    bounds: { x: number; y: number; width: number; height: number }
    ids: string[]
    initialSelected: Set<string>
    dx: number
    dy: number
    originX: number
    originY: number
    scaleX: number
    scaleY: number
    angleDeg: number
    uniform: boolean
    moved: boolean
    // 頂点ドラッグ用
    vertexNodeId?: string
    cmdIndex?: number
    coordOffset?: number
    baseCommands?: any[][]
    workingCommands?: any[][]
    // コネクター新規作成・繋ぎ直し用
    connStart?: ConnectorEndpoint
    connEnd?: ConnectorEndpoint
    //snapPort?: { nodeId: string; port: PortSide; x: number; y: number } | null;
    snapPort?: {
      nodeId: string
      port: PortSide
      t?: number
      x: number
      y: number
    } | null

    reconnectId?: string
    reconnectEnd?: 'start' | 'end'
    reconnectEndpoint?: ConnectorEndpoint
    reconnectPreview?: any[][]
    // カギ線中継点ドラッグ用
    waypointConnId?: string
    waypointSegIndex?: number
    waypointAxis?: 'x' | 'y'
    baseWaypoints?: [number, number][]
    workingWaypoints?: [number, number][]
  } | null = null

  const getSelectionBounds = (selectedIds: Set<string>) => {
    const list = [...selectedIds].map(id => boxMap.get(id)).filter(Boolean) as {
      x: number
      y: number
      width: number
      height: number
    }[]
    if (!list.length) return null
    const x = Math.min(...list.map(b => b.x))
    const y = Math.min(...list.map(b => b.y))
    return {
      x,
      y,
      width: Math.max(...list.map(b => b.x + b.width)) - x,
      height: Math.max(...list.map(b => b.y + b.height)) - y,
    }
  }

  const transformBox = (box: { x: number; y: number; width: number; height: number }) => {
    if (!gesture?.moved || gesture.mode === 'marquee' || gesture.mode === 'rotate') return box
    if (gesture.mode === 'translate') {
      return { ...box, x: box.x + gesture.dx, y: box.y + gesture.dy }
    }
    return {
      x: gesture.originX + (box.x - gesture.originX) * gesture.scaleX,
      y: gesture.originY + (box.y - gesture.originY) * gesture.scaleY,
      width: box.width * gesture.scaleX,
      height: box.height * gesture.scaleY,
    }
  }

  // drawConnectorPorts の更新版
  const drawConnectorPorts = (
    currentZoom: number,
    excludeIds: Set<string>,
    snapTarget: {
      nodeId: string
      port: PortSide
      t?: number
      x: number
      y: number
    } | null,
  ) => {
    if (!overlayGroup) return
    const portR = 4.2 / currentZoom
    const counts = latestState.nodePortCounts

    for (const [id, box] of boxMap.entries()) {
      if (excludeIds.has(id)) continue
      const node = latestState.scene?.nodes?.find((n: any) => n.id === id)
      if (!node || node.kind !== 'path') continue

      const ports = getNodePortsList(box, counts[id] ?? 1)
      for (const p of ports) {
        const isSnapped =
          snapTarget?.nodeId === id &&
          snapTarget?.port === p.port &&
          Math.abs((snapTarget?.t ?? 0.5) - p.t) < 0.01

        const circle = document.createElementNS(SVG_NS, 'circle')
        circle.setAttribute('cx', String(p.x))
        circle.setAttribute('cy', String(p.y))
        circle.setAttribute('r', String(isSnapped ? portR * 1.6 : portR))
        circle.setAttribute('class', isSnapped ? 'connector-port is-snapped' : 'connector-port')
        overlayGroup.append(circle)
      }
    }
  }

  // 頂点・ベジェ制御点オーバーレイの描画
  const drawVertexEditor = (nodeId: string, currentZoom: number) => {
    if (!overlayGroup) return
    overlayGroup.replaceChildren()

    const node = latestState.scene?.nodes?.find((n: any) => n.id === nodeId)
    if (!node || node.kind !== 'path') return

    const commands: any[][] =
      gesture?.mode === 'vertex' && gesture.vertexNodeId === nodeId && gesture.workingCommands
        ? gesture.workingCommands
        : node.commands

    const anchorSize = 8 / currentZoom
    const halfAnchor = anchorSize / 2
    const ctrlRadius = 4.2 / currentZoom

    let curX = 0
    let curY = 0

    // 制御線（ベジェハンドルライン）を先に描画
    for (let ci = 0; ci < commands.length; ci++) {
      const cmd = commands[ci]
      const type = cmd[0]
      if (type === 'M' || type === 'L') {
        curX = cmd[1]
        curY = cmd[2]
      } else if (type === 'Q') {
        const [, cx, cy, ex, ey] = cmd
        const line1 = document.createElementNS(SVG_NS, 'line')
        line1.setAttribute('x1', String(curX))
        line1.setAttribute('y1', String(curY))
        line1.setAttribute('x2', String(cx))
        line1.setAttribute('y2', String(cy))
        line1.setAttribute('class', 'vertex-guide-line')
        overlayGroup.append(line1)

        const line2 = document.createElementNS(SVG_NS, 'line')
        line2.setAttribute('x1', String(cx))
        line2.setAttribute('y1', String(cy))
        line2.setAttribute('x2', String(ex))
        line2.setAttribute('y2', String(ey))
        line2.setAttribute('class', 'vertex-guide-line')
        overlayGroup.append(line2)

        curX = ex
        curY = ey
      } else if (type === 'C') {
        const [, x1, y1, x2, y2, ex, ey] = cmd
        const line1 = document.createElementNS(SVG_NS, 'line')
        line1.setAttribute('x1', String(curX))
        line1.setAttribute('y1', String(curY))
        line1.setAttribute('x2', String(x1))
        line1.setAttribute('y2', String(y1))
        line1.setAttribute('class', 'vertex-guide-line')
        overlayGroup.append(line1)

        const line2 = document.createElementNS(SVG_NS, 'line')
        line2.setAttribute('x1', String(x2))
        line2.setAttribute('y1', String(y2))
        line2.setAttribute('x2', String(ex))
        line2.setAttribute('y2', String(ey))
        line2.setAttribute('class', 'vertex-guide-line')
        overlayGroup.append(line2)

        curX = ex
        curY = ey
      }
    }

    // ハンドル（制御点＝丸、アンカー頂点＝四角）を描画
    for (let ci = 0; ci < commands.length; ci++) {
      const cmd = commands[ci]
      const type = cmd[0]
      if (type === 'Z') continue

      if (type === 'Q') {
        const ctrl = document.createElementNS(SVG_NS, 'circle')
        ctrl.setAttribute('cx', String(cmd[1]))
        ctrl.setAttribute('cy', String(cmd[2]))
        ctrl.setAttribute('r', String(ctrlRadius))
        ctrl.setAttribute('class', 'vertex-control-handle')
        ctrl.setAttribute('data-vertex-cmd', String(ci))
        ctrl.setAttribute('data-vertex-offset', '1')
        overlayGroup.append(ctrl)

        const end = document.createElementNS(SVG_NS, 'rect')
        end.setAttribute('x', String(cmd[3] - halfAnchor))
        end.setAttribute('y', String(cmd[4] - halfAnchor))
        end.setAttribute('width', String(anchorSize))
        end.setAttribute('height', String(anchorSize))
        end.setAttribute('class', 'vertex-anchor-handle')
        end.setAttribute('data-vertex-cmd', String(ci))
        end.setAttribute('data-vertex-offset', '3')
        overlayGroup.append(end)
      } else if (type === 'C') {
        for (const offset of [1, 3]) {
          const ctrl = document.createElementNS(SVG_NS, 'circle')
          ctrl.setAttribute('cx', String(cmd[offset]))
          ctrl.setAttribute('cy', String(cmd[offset + 1]))
          ctrl.setAttribute('r', String(ctrlRadius))
          ctrl.setAttribute('class', 'vertex-control-handle')
          ctrl.setAttribute('data-vertex-cmd', String(ci))
          ctrl.setAttribute('data-vertex-offset', String(offset))
          overlayGroup.append(ctrl)
        }

        const end = document.createElementNS(SVG_NS, 'rect')
        end.setAttribute('x', String(cmd[5] - halfAnchor))
        end.setAttribute('y', String(cmd[6] - halfAnchor))
        end.setAttribute('width', String(anchorSize))
        end.setAttribute('height', String(anchorSize))
        end.setAttribute('class', 'vertex-anchor-handle')
        end.setAttribute('data-vertex-cmd', String(ci))
        end.setAttribute('data-vertex-offset', '5')
        overlayGroup.append(end)
      } else {
        const pt = document.createElementNS(SVG_NS, 'rect')
        pt.setAttribute('x', String(cmd[1] - halfAnchor))
        pt.setAttribute('y', String(cmd[2] - halfAnchor))
        pt.setAttribute('width', String(anchorSize))
        pt.setAttribute('height', String(anchorSize))
        pt.setAttribute('class', 'vertex-anchor-handle')
        pt.setAttribute('data-vertex-cmd', String(ci))
        pt.setAttribute('data-vertex-offset', '1')
        overlayGroup.append(pt)
      }
    }
  }
  const drawSelection = (selectedIds: Set<string>, currentZoom: number) => {
    if (!overlayGroup) return

    // コネクター新規接続モード中は全図形の接続ポートとプレビュー線を表示
    const cMode = latestState.connectorMode

    if (cMode) {
      overlayGroup.replaceChildren()
      //const exclude = new Set<string>(Object.keys(props.store.connectors()));
      const exclude = new Set<string>(Object.keys(latestState.connectors))
      drawConnectorPorts(currentZoom, exclude, gesture?.snapPort ?? null)

      if (gesture?.mode === 'connect' && gesture.connStart && gesture.connEnd) {
        const pts = computeConnectorPoints(
          gesture.connStart,
          gesture.connEnd,
          cMode,
          gesture.connStart.nodeId ? boxMap.get(gesture.connStart.nodeId) : null,
          gesture.connEnd.nodeId ? boxMap.get(gesture.connEnd.nodeId) : null,
        )
        const cmds = buildConnectorCommands(pts, 11, {
          style: cMode,
          start: gesture.connStart,
          end: gesture.connEnd,
        })
        const preview = document.createElementNS(SVG_NS, 'path')
        preview.setAttribute('d', cmds.map((c: any[]) => c.join(' ')).join(' '))
        preview.setAttribute('class', 'connector-preview-path')
        overlayGroup.append(preview)
      }

      return
    }

    const vId = latestState.editingVertexId

    if (vId && selectedIds.has(vId) && selectedIds.size === 1) {
      drawVertexEditor(vId, currentZoom)
      return
    }

    overlayGroup.replaceChildren()

    // 単一選択がコネクターの場合は、始点・終点の繋ぎ直しハンドルを表示
    if (selectedIds.size === 1) {
      const singleId = [...selectedIds][0]
      //const connRec = props.store.connectors()[singleId];
      const connRec = latestState.connectors[singleId]

      if (connRec) {
        //const exclude = new Set<string>([
        //  singleId,
        //  ...Object.keys(props.store.connectors()),
        //]);

        const exclude = new Set<string>([singleId, ...Object.keys(latestState.connectors)])

        if (gesture?.mode === 'reconnect' && gesture.reconnectPreview) {
          drawConnectorPorts(currentZoom, exclude, gesture.snapPort ?? null)
          const previewPath = document.createElementNS(SVG_NS, 'path')
          previewPath.setAttribute(
            'd',
            gesture.reconnectPreview.map((c: any[]) => c.join(' ')).join(' '),
          )
          previewPath.setAttribute('class', 'connector-preview-path')
          overlayGroup.append(previewPath)
        }

        const r = 5.5 / currentZoom
        for (const endKey of ['start', 'end'] as const) {
          const ep =
            gesture?.mode === 'reconnect' &&
            gesture.reconnectEnd === endKey &&
            gesture.reconnectEndpoint
              ? gesture.reconnectEndpoint
              : connRec[endKey]

          const handle = document.createElementNS(SVG_NS, 'circle')
          handle.setAttribute('cx', String(ep.x))
          handle.setAttribute('cy', String(ep.y))
          handle.setAttribute('r', String(r))
          handle.setAttribute('class', 'connector-endpoint-handle')
          handle.setAttribute('data-conn-id', singleId)
          handle.setAttribute('data-conn-end', endKey)
          overlayGroup.append(handle)
        }

        // カギ線かつ「中継点の手動制御」が ON の場合、各中間セグメントの中央にひし形ハンドルを表示
        if (connRec.style === 'elbow' && connRec.manualRoute) {
          const pts: [number, number][] =
            gesture?.mode === 'waypoint' &&
            gesture.waypointConnId === singleId &&
            gesture.workingWaypoints
              ? gesture.workingWaypoints
              : resolveConnectorRoutePoints(
                  connRec,
                  connRec.start.nodeId ? boxMap.get(connRec.start.nodeId) : null,
                  connRec.end.nodeId ? boxMap.get(connRec.end.nodeId) : null,
                )

          const halfW = 4.6 / currentZoom
          // 両端の図形ポート直結セグメント（i=0 と i=pts.length-2）を除く中間セグメントを操作対象にする
          for (let i = 1; i < pts.length - 2; i++) {
            const [x1, y1] = pts[i]
            const [x2, y2] = pts[i + 1]
            const isHoriz = Math.abs(y1 - y2) < 0.5 && Math.abs(x1 - x2) > 2
            const isVert = Math.abs(x1 - x2) < 0.5 && Math.abs(y1 - y2) > 2
            if (!isHoriz && !isVert) continue

            const mx = (x1 + x2) / 2
            const my = (y1 + y2) / 2
            const axis = isHoriz ? 'y' : 'x'

            const diamond = document.createElementNS(SVG_NS, 'polygon')
            diamond.setAttribute(
              'points',
              `${mx},${my - halfW} ${mx + halfW},${my} ${mx},${my + halfW} ${mx - halfW},${my}`,
            )
            diamond.setAttribute('class', 'connector-waypoint-handle')
            diamond.setAttribute('data-waypoint-conn', singleId)
            diamond.setAttribute('data-waypoint-seg', String(i))
            diamond.setAttribute('data-waypoint-axis', axis)
            diamond.style.cursor = axis === 'y' ? 'ns-resize' : 'ew-resize'
            overlayGroup.append(diamond)
          }
        }

        return
      }
    }

    const bounds = getSelectionBounds(selectedIds)
    if (!bounds) return

    const current = transformBox(bounds)

    const group = document.createElementNS(SVG_NS, 'g')
    if (gesture?.mode === 'rotate' && gesture.moved) {
      group.setAttribute(
        'transform',
        `rotate(${gesture.angleDeg} ${gesture.originX} ${gesture.originY})`,
      )
    }

    const rect = document.createElementNS(SVG_NS, 'rect')
    rect.setAttribute('x', String(current.x))
    rect.setAttribute('y', String(current.y))
    rect.setAttribute('width', String(current.width))
    rect.setAttribute('height', String(current.height))
    rect.setAttribute('class', 'selection-outline')
    group.append(rect)

    const hs = 8 / currentZoom
    const half = hs / 2
    const x0 = current.x
    const xMid = current.x + current.width / 2
    const x1 = current.x + current.width
    const y0 = current.y
    const yMid = current.y + current.height / 2
    const y1 = current.y + current.height

    const handles: { dir: HandleDir; cx: number; cy: number }[] = [
      { dir: 'nw', cx: x0, cy: y0 },
      { dir: 'n', cx: xMid, cy: y0 },
      { dir: 'ne', cx: x1, cy: y0 },
      { dir: 'e', cx: x1, cy: yMid },
      { dir: 'se', cx: x1, cy: y1 },
      { dir: 's', cx: xMid, cy: y1 },
      { dir: 'sw', cx: x0, cy: y1 },
      { dir: 'w', cx: x0, cy: yMid },
    ]

    for (const h of handles) {
      const handle = document.createElementNS(SVG_NS, 'rect')
      handle.setAttribute('x', String(h.cx - half))
      handle.setAttribute('y', String(h.cy - half))
      handle.setAttribute('width', String(hs))
      handle.setAttribute('height', String(hs))
      handle.setAttribute('class', 'selection-handle')
      handle.setAttribute('data-resize-handle', h.dir)
      handle.style.cursor = HANDLE_CURSORS[h.dir]
      group.append(handle)
    }

    // 選択対象に図形（path）が含まれている場合は回転ハンドルを表示
    const hasRotatablePath = [...selectedIds].some(id => {
      const node = latestState.scene?.nodes?.find((n: any) => n.id === id)
      return node?.kind === 'path'
    })

    if (hasRotatablePath) {
      const stemLen = 22 / currentZoom
      const rotCy = y0 - stemLen
      const rotR = 5.2 / currentZoom

      const stem = document.createElementNS(SVG_NS, 'line')
      stem.setAttribute('x1', String(xMid))
      stem.setAttribute('y1', String(y0))
      stem.setAttribute('x2', String(xMid))
      stem.setAttribute('y2', String(rotCy))
      stem.setAttribute('class', 'rotation-stem')
      group.append(stem)

      const rotHandle = document.createElementNS(SVG_NS, 'circle')
      rotHandle.setAttribute('cx', String(xMid))
      rotHandle.setAttribute('cy', String(rotCy))
      rotHandle.setAttribute('r', String(rotR))
      rotHandle.setAttribute('class', 'rotation-handle')
      rotHandle.setAttribute('data-rotate-handle', 'true')
      group.append(rotHandle)

      if (gesture?.mode === 'rotate' && gesture.moved) {
        const label = document.createElementNS(SVG_NS, 'text')
        label.setAttribute('x', String(xMid))
        label.setAttribute('y', String(rotCy - 10 / currentZoom))
        label.setAttribute('text-anchor', 'middle')
        label.setAttribute('font-size', String(11 / currentZoom))
        label.setAttribute('class', 'rotation-angle-label')
        label.textContent = `${Math.round(gesture.angleDeg)}°`
        group.append(label)
      }
    }

    overlayGroup.append(group)
  }

  const drawMarquee = () => {
    if (!overlayGroup || !gesture || gesture.mode !== 'marquee') return
    overlayGroup.replaceChildren()
    const x = Math.min(gesture.start.x, gesture.current.x)
    const y = Math.min(gesture.start.y, gesture.current.y)
    const width = Math.abs(gesture.current.x - gesture.start.x)
    const height = Math.abs(gesture.current.y - gesture.start.y)

    const rect = document.createElementNS(SVG_NS, 'rect')
    rect.setAttribute('x', String(x))
    rect.setAttribute('y', String(y))
    rect.setAttribute('width', String(width))
    rect.setAttribute('height', String(height))
    rect.setAttribute('class', 'marquee-selection')
    overlayGroup.append(rect)
  }

  const resizeCanvas = (scene: any, mode: string, selectedIds: Set<string>) => {
    if (!scene || !scrollContainer || !slideSurface) return
    let z = 1
    if (mode === 'fit') {
      const style = getComputedStyle(scrollContainer)
      const availW =
        scrollContainer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const availH =
        scrollContainer.clientHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom)
      if (availW > 50 && availH > 50) {
        z = Math.max(0.03, Math.min(availW / scene.width, availH / scene.height))
      } else {
        z = 0.8
      }
    } else {
      z = Number(mode)
    }
    setZoomScale(z)
    slideSurface.style.width = `${scene.width * z}px`
    slideSurface.style.height = `${scene.height * z}px`
    drawSelection(selectedIds, z)
  }

  const measureBoxes = () => {
    boxMap.clear()
    for (const [id, el] of elementMap) {
      try {
        const b = el.getBBox()
        if ([b.x, b.y, b.width, b.height].every(Number.isFinite)) {
          boxMap.set(id, { x: b.x, y: b.y, width: b.width, height: b.height })
        }
      } catch {
        // skip
      }
    }
  }
  // シーンデータ更新時に SVG DOM を再構築
  createEffect(
    () => props.store.doc()?.scene,
    scene => {
      if (!scene || !slideSurface) return

      svgRoot = document.createElementNS(SVG_NS, 'svg')
      svgRoot.setAttribute('xmlns', SVG_NS)
      svgRoot.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`)
      svgRoot.setAttribute('width', '100%')
      svgRoot.setAttribute('height', '100%')
      svgRoot.setAttribute('class', 'scene-projection')

      const defs = document.createElementNS(SVG_NS, 'defs')
      svgRoot.append(defs)

      elementMap.clear()

      for (const node of scene.nodes) {
        if (node.kind === 'path') {
          const path = document.createElementNS(SVG_NS, 'path')
          path.setAttribute('data-object-id', node.id)
          path.setAttribute('d', node.commands.map((c: any) => c.join(' ')).join(' '))
          if (node.fill) {
            path.setAttribute('fill', `#${node.fill.color}`)
            path.setAttribute('fill-opacity', String(node.fill.opacity))
          } else {
            path.setAttribute('fill', 'none')
          }
          if (node.stroke) {
            path.setAttribute('stroke', `#${node.stroke.color}`)
            path.setAttribute('stroke-opacity', String(node.stroke.opacity))
            path.setAttribute('stroke-width', String(node.stroke.width))
            path.setAttribute('stroke-linecap', node.stroke.linecap)
            path.setAttribute('stroke-linejoin', node.stroke.linejoin)
            path.setAttribute('stroke-miterlimit', String(node.stroke.miterlimit))
            if (node.stroke.dash) {
              path.setAttribute('stroke-dasharray', node.stroke.dash.join(' '))
            }
          }

          if (node.shadow) {
            const filterId = `shadow-${node.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
            const filter = document.createElementNS(SVG_NS, 'filter')
            filter.setAttribute('id', filterId)
            filter.setAttribute('x', '-30%')
            filter.setAttribute('y', '-30%')
            filter.setAttribute('width', '160%')
            filter.setAttribute('height', '160%')

            const rad = ((node.shadow.angle ?? 45) * Math.PI) / 180
            const dx = Math.cos(rad) * node.shadow.distance
            const dy = Math.sin(rad) * node.shadow.distance

            const feDrop = document.createElementNS(SVG_NS, 'feDropShadow')
            feDrop.setAttribute('dx', String(Number(dx.toFixed(2))))
            feDrop.setAttribute('dy', String(Number(dy.toFixed(2))))
            feDrop.setAttribute('stdDeviation', String(Number((node.shadow.blur / 2).toFixed(2))))
            feDrop.setAttribute('flood-color', `#${node.shadow.color}`)
            feDrop.setAttribute('flood-opacity', String(node.shadow.opacity))

            filter.append(feDrop)
            defs.append(filter)
            path.setAttribute('filter', `url(#${filterId})`)
          }

          svgRoot.append(path)
          elementMap.set(node.id, path)
        } else if (node.kind === 'text') {
          const text = document.createElementNS(SVG_NS, 'text')
          text.setAttribute('data-object-id', node.id)
          text.setAttribute('x', String(node.x))
          text.setAttribute('y', String(node.y))
          text.setAttribute('font-family', node.fontFamily)
          text.setAttribute('font-size', String(node.fontSize))
          text.setAttribute('font-weight', String(node.fontWeight))
          text.setAttribute('font-style', node.fontStyle)
          text.setAttribute('text-anchor', node.anchor)
          text.setAttribute('xml:space', 'preserve')
          text.setAttribute('fill', `#${node.fill.color}`)
          text.setAttribute('fill-opacity', String(node.fill.opacity))
          text.textContent = node.text
          svgRoot.append(text)
          elementMap.set(node.id, text)
        }
      }

      const overlaySvg = document.createElementNS(SVG_NS, 'svg')
      overlaySvg.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`)
      overlaySvg.setAttribute('width', '100%')
      overlaySvg.setAttribute('height', '100%')
      overlaySvg.setAttribute('class', 'selection-overlay')
      overlayGroup = document.createElementNS(SVG_NS, 'g')
      overlaySvg.append(overlayGroup)

      slideSurface.replaceChildren(svgRoot, overlaySvg)
      measureBoxes()

      document.fonts.ready.then(() => {
        requestAnimationFrame(() => {
          measureBoxes()
        })
      })
    },
  )

  // シーン・選択状態・ズーム・頂点編集・コネクターモード・ポート数の変更時にオーバーレイを再描画
  createEffect(
    () => ({
      scene: props.store.doc()?.scene,
      selectedIds: props.store.selectedIds(),
      zoom: props.store.zoom(),
      editingVertexId: editingVertexId(),
      connectorMode: props.store.connectorMode(),
      nodePortCounts: props.store.nodePortCounts(),
      connectors: props.store.connectors(),
    }),
    state => {
      latestState = state
      if (
        state.editingVertexId &&
        (!state.selectedIds.has(state.editingVertexId) || state.selectedIds.size !== 1)
      ) {
        setEditingVertexId(null)
      }
      resizeCanvas(state.scene, state.zoom, state.selectedIds)
    },
  )

  onSettled(() => {
    const observer = new ResizeObserver(() => {
      if (!gesture) {
        resizeCanvas(latestState.scene, latestState.zoom, latestState.selectedIds)
      }
    })
    observer.observe(scrollContainer)

    const onWheel = (e: WheelEvent) => {
      if (props.store.busy() || !props.store.doc()?.scene) return
      e.preventDefault()

      const current = zoomScale()
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      const next = Math.max(0.1, Math.min(4, Number((current * factor).toFixed(2))))

      props.store.setZoom(String(next))
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (props.store.connectorMode()) {
          e.stopPropagation()
          props.store.setConnectorMode(null)
          return
        }
        if (editingVertexId()) {
          e.stopPropagation()
          setEditingVertexId(null)
        }
      }
    }

    scrollContainer.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown, true)

    return () => {
      observer.disconnect()
      scrollContainer.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  })

  const pointFromEvent = (e: PointerEvent) => {
    const matrix = svgRoot?.getScreenCTM()
    if (!matrix) return null
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
  }

  let lastClickTime = 0
  let lastClickId: string | null = null

  // テキストのインライン編集を開始
  const startTextEdit = (hitId: string) => {
    if (props.store.busy() || !svgRoot || !slideSurface) return false

    const node = latestState.scene?.nodes?.find((n: any) => n.id === hitId)
    if (!node || node.kind !== 'text') return false

    const el = elementMap.get(hitId)
    if (!el) return false

    const surfaceRect = slideSurface.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const z = zoomScale()

    const scaledFontSize = node.fontSize * z
    const inputHeight = Math.max(26, elRect.height + 10)
    const inputWidth = Math.max(150, elRect.width + 56)

    let left = elRect.left - surfaceRect.left - 6
    if (node.anchor === 'middle') {
      left = elRect.left - surfaceRect.left + elRect.width / 2 - inputWidth / 2
    } else if (node.anchor === 'end') {
      left = elRect.right - surfaceRect.left - inputWidth + 6
    }

    const top = elRect.top - surfaceRect.top - 5

    setEditingText({
      id: node.id,
      value: node.text,
      left,
      top,
      width: inputWidth,
      height: inputHeight,
      fontSize: scaledFontSize,
      fontFamily: node.fontFamily,
      fontWeight: node.fontWeight,
      fontStyle: node.fontStyle,
      color: `#${node.fill.color}`,
      anchor: node.anchor,
    })

    setTimeout(() => {
      inlineInputRef?.focus()
      inlineInputRef?.select()
    }, 0)
    return true
  }

  // テキスト編集の確定
  const commitTextEdit = async () => {
    const current = editingText()
    if (!current) return
    setEditingText(null)

    const trimmed = current.value.trim()
    if (!trimmed) return

    const originalNode = latestState.scene?.nodes?.find((n: any) => n.id === current.id)
    if (originalNode && originalNode.text !== current.value) {
      await props.store.edit([
        {
          type: 'update',
          id: current.id,
          changes: { text: current.value },
        },
      ])
    }
  }

  const onPointerDown = (e: PointerEvent) => {
    if (props.store.busy() || !svgRoot || e.button !== 0 || gesture) return
    const pt = pointFromEvent(e)
    if (!pt) return

    const target = e.target as Element

    // 0-A. 既存コネクターの端点（緑ハンドル）ドラッグによる繋ぎ直し開始
    const connEndAttr = target.getAttribute('data-conn-end') as 'start' | 'end' | null
    const connIdAttr = target.getAttribute('data-conn-id')
    if (connEndAttr && connIdAttr) {
      const rec = props.store.connectors()[connIdAttr]
      if (rec) {
        e.preventDefault()
        scrollContainer.setPointerCapture(e.pointerId)
        gesture = {
          mode: 'reconnect',
          pointerId: e.pointerId,
          start: pt,
          current: pt,
          clientX: e.clientX,
          clientY: e.clientY,
          bounds: { x: pt.x, y: pt.y, width: 0, height: 0 },
          ids: [connIdAttr],
          initialSelected: new Set([connIdAttr]),
          dx: 0,
          dy: 0,
          originX: pt.x,
          originY: pt.y,
          scaleX: 1,
          scaleY: 1,
          angleDeg: 0,
          uniform: false,
          moved: false,
          reconnectId: connIdAttr,
          reconnectEnd: connEndAttr,
          reconnectEndpoint: { ...rec[connEndAttr] },
        }
        return
      }
    }

    // 0-A2. カギ線コネクターの中継点（ひし形ハンドル）ドラッグ開始
    const wpConnId = target.getAttribute('data-waypoint-conn')
    const wpSegAttr = target.getAttribute('data-waypoint-seg')
    const wpAxis = target.getAttribute('data-waypoint-axis') as 'x' | 'y' | null
    if (wpConnId && wpSegAttr !== null && wpAxis) {
      const rec = props.store.connectors()[wpConnId]
      if (rec && rec.style === 'elbow' && rec.manualRoute) {
        const pts = resolveConnectorRoutePoints(
          rec,
          rec.start.nodeId ? boxMap.get(rec.start.nodeId) : null,
          rec.end.nodeId ? boxMap.get(rec.end.nodeId) : null,
        )
        e.preventDefault()
        scrollContainer.setPointerCapture(e.pointerId)
        gesture = {
          mode: 'waypoint',
          pointerId: e.pointerId,
          start: pt,
          current: pt,
          clientX: e.clientX,
          clientY: e.clientY,
          bounds: { x: pt.x, y: pt.y, width: 0, height: 0 },
          ids: [wpConnId],
          initialSelected: new Set([wpConnId]),
          dx: 0,
          dy: 0,
          originX: pt.x,
          originY: pt.y,
          scaleX: 1,
          scaleY: 1,
          angleDeg: 0,
          uniform: false,
          moved: false,
          waypointConnId: wpConnId,
          waypointSegIndex: Number(wpSegAttr),
          waypointAxis: wpAxis,
          baseWaypoints: pts.map(p => [p[0], p[1]]),
          workingWaypoints: pts.map(p => [p[0], p[1]]),
        }
        return
      }
    }

    // 0-B. コネクター新規接続モード中のドラッグ開始
    const cMode = props.store.connectorMode()
    if (cMode) {
      const exclude = new Set<string>(Object.keys(props.store.connectors()))
      const snapped = findNearestPort(
        pt,
        boxMap,
        exclude,
        24 / zoomScale(),
        props.store.nodePortCounts(),
      )
      const startEp: ConnectorEndpoint = snapped
        ? {
            nodeId: snapped.nodeId,
            port: snapped.port,
            t: snapped.t,
            x: snapped.x,
            y: snapped.y,
          }
        : {
            nodeId: null,
            port: 'right',
            t: 0.5,
            x: Number(pt.x.toFixed(2)),
            y: Number(pt.y.toFixed(2)),
          }

      e.preventDefault()
      scrollContainer.setPointerCapture(e.pointerId)
      gesture = {
        mode: 'connect',
        pointerId: e.pointerId,
        start: pt,
        current: pt,
        clientX: e.clientX,
        clientY: e.clientY,
        bounds: { x: pt.x, y: pt.y, width: 0, height: 0 },
        ids: [],
        initialSelected: new Set(),
        dx: 0,
        dy: 0,
        originX: pt.x,
        originY: pt.y,
        scaleX: 1,
        scaleY: 1,
        angleDeg: 0,
        uniform: false,
        moved: false,
        connStart: startEp,
        connEnd: { ...startEp },
        snapPort: snapped,
      }
      drawSelection(latestState.selectedIds, zoomScale())
      return
    }

    // 1. 頂点・制御点ハンドルのドラッグ判定
    const vertexCmdAttr = target.getAttribute('data-vertex-cmd')
    const vertexOffsetAttr = target.getAttribute('data-vertex-offset')
    if (vertexCmdAttr !== null && vertexOffsetAttr !== null && editingVertexId()) {
      const nodeId = editingVertexId()!
      const node = latestState.scene?.nodes?.find((n: any) => n.id === nodeId)
      if (node && node.kind === 'path') {
        e.preventDefault()
        scrollContainer.setPointerCapture(e.pointerId)
        const cloned = JSON.parse(JSON.stringify(node.commands))
        gesture = {
          mode: 'vertex',
          pointerId: e.pointerId,
          start: pt,
          current: pt,
          clientX: e.clientX,
          clientY: e.clientY,
          bounds: { x: pt.x, y: pt.y, width: 0, height: 0 },
          ids: [nodeId],
          initialSelected: new Set([nodeId]),
          dx: 0,
          dy: 0,
          originX: pt.x,
          originY: pt.y,
          scaleX: 1,
          scaleY: 1,
          angleDeg: 0,
          uniform: false,
          moved: false,
          vertexNodeId: nodeId,
          cmdIndex: Number(vertexCmdAttr),
          coordOffset: Number(vertexOffsetAttr),
          baseCommands: cloned,
          workingCommands: JSON.parse(JSON.stringify(cloned)),
        }
        return
      }
    }

    // 2. 回転ハンドルのドラッグ判定
    const isRotateHandle = target.getAttribute('data-rotate-handle') === 'true'
    if (isRotateHandle) {
      const bounds = getSelectionBounds(latestState.selectedIds)
      if (!bounds) return
      const originX = bounds.x + bounds.width / 2
      const originY = bounds.y + bounds.height / 2
      e.preventDefault()
      scrollContainer.setPointerCapture(e.pointerId)
      gesture = {
        mode: 'rotate',
        pointerId: e.pointerId,
        start: pt,
        current: pt,
        clientX: e.clientX,
        clientY: e.clientY,
        bounds,
        ids: [...latestState.selectedIds],
        initialSelected: new Set(latestState.selectedIds),
        dx: 0,
        dy: 0,
        originX,
        originY,
        scaleX: 1,
        scaleY: 1,
        angleDeg: 0,
        uniform: false,
        moved: false,
      }
      return
    }

    const handleAttr = target.getAttribute('data-resize-handle') as HandleDir | null

    if (!handleAttr) {
      const hit =
        target.closest('[data-object-id]')?.getAttribute('data-object-id') ??
        document
          .elementsFromPoint(e.clientX, e.clientY)
          .find(el => el.hasAttribute('data-object-id'))
          ?.getAttribute('data-object-id') ??
        null

      // ダブルクリック判定（グループ内要素なら個別選択／テキストなら即編集／単一図形なら頂点編集）
      const now = Date.now()
      if (hit && hit === lastClickId && now - lastClickTime < 400) {
        lastClickTime = 0
        lastClickId = null
        const node = latestState.scene?.nodes?.find((n: any) => n.id === hit)
        const isGrouped = Boolean(props.store.getGroupPrefix(hit))
        const isAlreadySingleTarget =
          latestState.selectedIds.size === 1 && latestState.selectedIds.has(hit)

        if (node?.kind === 'text') {
          props.store.selectSingleMember(hit)
          if (startTextEdit(hit)) {
            e.preventDefault()
            e.stopPropagation()
            return
          }
        } else if (node?.kind === 'path') {
          if (isGrouped && !isAlreadySingleTarget) {
            // グループ選択状態からのダブルクリック：まずグループ内の該当1要素だけを個別選択
            props.store.selectSingleMember(hit)
            e.preventDefault()
            e.stopPropagation()
            return
          }
          // すでに単一選択されている場合は頂点（可動点）編集モードへ移行
          props.store.selectSingleMember(hit)
          setEditingVertexId(hit)
          e.preventDefault()
          e.stopPropagation()
          return
        }
      }
      lastClickTime = now
      lastClickId = hit

      // 頂点編集モード中に別の場所をクリックしたら解除
      if (editingVertexId() && hit !== editingVertexId()) {
        setEditingVertexId(null)
      }

      if (!hit) {
        const base = e.shiftKey ? new Set(latestState.selectedIds) : new Set<string>()
        if (!e.shiftKey) props.store.selectObject(null)
        e.preventDefault()
        scrollContainer.setPointerCapture(e.pointerId)
        gesture = {
          mode: 'marquee',
          pointerId: e.pointerId,
          start: pt,
          current: pt,
          clientX: e.clientX,
          clientY: e.clientY,
          bounds: { x: pt.x, y: pt.y, width: 0, height: 0 },
          ids: [],
          initialSelected: base,
          dx: 0,
          dy: 0,
          originX: pt.x,
          originY: pt.y,
          scaleX: 1,
          scaleY: 1,
          angleDeg: 0,
          uniform: false,
          moved: false,
        }
        return
      }

      // 次の選択セットを同期的に確定（Solid 2.0 のバッチ更新完了前でも即座にドラッグ可能にする）
      const prefix = props.store.getGroupPrefix(hit)
      const groupMembers = prefix
        ? props.store
            .nodes()
            .filter((n: any) => n.id.startsWith(prefix))
            .map((n: any) => n.id)
        : [hit]

      const nextSelected = new Set<string>(e.shiftKey ? latestState.selectedIds : [])

      if (e.shiftKey) {
        const allSelected = groupMembers.every((id: string) => nextSelected.has(id))
        if (allSelected) {
          groupMembers.forEach((id: string) => nextSelected.delete(id))
        } else {
          groupMembers.forEach((id: string) => nextSelected.add(id))
        }
        props.store.selectObject(hit, true)
      } else if (!latestState.selectedIds.has(hit)) {
        groupMembers.forEach((id: string) => nextSelected.add(id))
        props.store.selectObject(hit, false)
      } else {
        // すでに選択済みの図形（複数選択含む）を2回目以降にドラッグする場合
        latestState.selectedIds.forEach((id: string) => nextSelected.add(id))
      }

      latestState.selectedIds = nextSelected
    }
    const bounds = getSelectionBounds(latestState.selectedIds)
    if (!bounds) return

    let originX = bounds.x
    let originY = bounds.y
    if (handleAttr) {
      if (handleAttr.includes('w')) originX = bounds.x + bounds.width
      if (handleAttr.includes('n')) originY = bounds.y + bounds.height
    }

    // 移動（translate）時、選択対象に親枠コンテナ（body / zone / box）が含まれる場合は
    // その枠の内側に中心点が含まれる他の図形・テキストも相対位置を維持して一緒に移動させる
    const movingIdSet = new Set<string>(latestState.selectedIds)
    if (!handleAttr) {
      const containerFrames = [...latestState.selectedIds]
        .filter(id => /--(body|zone|box)$/.test(id))
        .map(id => boxMap.get(id))
        .filter(Boolean) as { x: number; y: number; width: number; height: number }[]

      if (containerFrames.length > 0) {
        const connIdSet = new Set<string>(Object.keys(latestState.connectors))
        for (const [otherId, otherBox] of boxMap.entries()) {
          if (movingIdSet.has(otherId) || connIdSet.has(otherId)) continue
          const cx = otherBox.x + otherBox.width / 2
          const cy = otherBox.y + otherBox.height / 2
          const isInside = containerFrames.some(
            f => cx >= f.x && cx <= f.x + f.width && cy >= f.y && cy <= f.y + f.height,
          )
          if (isInside) {
            // グループ化された子パーツならグループ全員を同行させる
            const childPrefix = props.store.getGroupPrefix(otherId)
            if (childPrefix) {
              for (const n of latestState.scene?.nodes ?? []) {
                if (String(n.id).startsWith(childPrefix)) {
                  movingIdSet.add(n.id)
                }
              }
            } else {
              movingIdSet.add(otherId)
            }
          }
        }
      }
    }

    e.preventDefault()
    scrollContainer.setPointerCapture(e.pointerId)
    gesture = {
      mode: handleAttr ? 'scale' : 'translate',
      handleDir: handleAttr ?? undefined,
      pointerId: e.pointerId,
      start: pt,
      current: pt,
      clientX: e.clientX,
      clientY: e.clientY,
      bounds,
      ids: [...movingIdSet],
      initialSelected: new Set(latestState.selectedIds),
      dx: 0,
      dy: 0,
      originX,
      originY,
      scaleX: 1,
      scaleY: 1,
      angleDeg: 0,
      uniform: false,
      moved: false,
    }

  }
  const onPointerMove = (e: PointerEvent) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return
    const pt = pointFromEvent(e)
    if (!pt) return
    if (!gesture.moved && Math.hypot(e.clientX - gesture.clientX, e.clientY - gesture.clientY) < 3)
      return

    gesture.moved = true
    gesture.current = pt

    // 新規コネクター接続中のポート吸着＆プレビュー描画
    if (gesture.mode === 'connect' && gesture.connStart) {
      const exclude = new Set<string>(Object.keys(props.store.connectors()))
      const snapped = findNearestPort(
        pt,
        boxMap,
        exclude,
        24 / zoomScale(),
        props.store.nodePortCounts(),
      )
      gesture.snapPort = snapped
      gesture.connEnd = snapped
        ? {
            nodeId: snapped.nodeId,
            port: snapped.port,
            t: snapped.t,
            x: snapped.x,
            y: snapped.y,
          }
        : {
            nodeId: null,
            port: 'left',
            t: 0.5,
            x: Number(pt.x.toFixed(2)),
            y: Number(pt.y.toFixed(2)),
          }
      drawSelection(latestState.selectedIds, zoomScale())
      return
    }

    // カギ線中継点（セグメント）の平行スライドプレビュー
    if (
      gesture.mode === 'waypoint' &&
      gesture.waypointConnId &&
      gesture.baseWaypoints &&
      gesture.waypointSegIndex !== undefined &&
      gesture.waypointAxis
    ) {
      const rec = props.store.connectors()[gesture.waypointConnId]
      if (rec) {
        const idx = gesture.waypointSegIndex
        const nextPts: [number, number][] = gesture.baseWaypoints.map(p => [p[0], p[1]])
        if (gesture.waypointAxis === 'x') {
          const nextX = Number(
            (gesture.baseWaypoints[idx][0] + (pt.x - gesture.start.x)).toFixed(2),
          )
          nextPts[idx][0] = nextX
          nextPts[idx + 1][0] = nextX
        } else {
          const nextY = Number(
            (gesture.baseWaypoints[idx][1] + (pt.y - gesture.start.y)).toFixed(2),
          )
          nextPts[idx][1] = nextY
          nextPts[idx + 1][1] = nextY
        }
        gesture.workingWaypoints = nextPts
        /*
      const cmds = buildConnectorCommands(nextPts, 11, {
        startArrow: rec.startArrow ?? 'none',
        endArrow: rec.endArrow ?? 'arrow',
      })
*/

        // プレビュー時も他コネクターとの交差飛び越しを反映
        const otherSegs = Object.values(latestState.connectors)
          .filter((c: any) => c.id !== gesture!.waypointConnId)
          .flatMap((c: any) => {
            const pts = resolveConnectorRoutePoints(
              c,
              c.start.nodeId ? boxMap.get(c.start.nodeId) : null,
              c.end.nodeId ? boxMap.get(c.end.nodeId) : null,
            )
            const segs: { x1: number; y1: number; x2: number; y2: number }[] = []
            for (let j = 0; j < pts.length - 1; j++) {
              segs.push({ x1: pts[j][0], y1: pts[j][1], x2: pts[j + 1][0], y2: pts[j + 1][1] })
            }
            return segs
          })

        const cmds = buildConnectorCommands(nextPts, 11, {
          lineJump: props.store.lineJump(),
          otherSegments: otherSegs,
          startArrow: rec.startArrow ?? 'none',
          endArrow: rec.endArrow ?? 'arrow',
        })

        elementMap
          .get(gesture.waypointConnId)
          ?.setAttribute('d', cmds.map((c: any[]) => c.join(' ')).join(' '))
        drawSelection(latestState.selectedIds, zoomScale())
      }
      return
    }

    // 既存コネクターの端点繋ぎ直しプレビュー描画
    if (gesture.mode === 'reconnect' && gesture.reconnectId && gesture.reconnectEnd) {
      const rec = props.store.connectors()[gesture.reconnectId]
      if (rec) {
        const exclude = new Set<string>([
          gesture.reconnectId,
          ...Object.keys(props.store.connectors()),
        ])
        const snapped = findNearestPort(
          pt,
          boxMap,
          exclude,
          24 / zoomScale(),
          props.store.nodePortCounts(),
        )
        gesture.snapPort = snapped

        const nextEp: ConnectorEndpoint = snapped
          ? {
              nodeId: snapped.nodeId,
              port: snapped.port,
              t: snapped.t,
              x: snapped.x,
              y: snapped.y,
            }
          : {
              nodeId: null,
              port: rec[gesture.reconnectEnd].port,
              t: 0.5,
              x: Number(pt.x.toFixed(2)),
              y: Number(pt.y.toFixed(2)),
            }
        gesture.reconnectEndpoint = nextEp

        const nextStart = gesture.reconnectEnd === 'start' ? nextEp : rec.start
        const nextEnd = gesture.reconnectEnd === 'end' ? nextEp : rec.end
        //const pts = computeConnectorPoints(nextStart, nextEnd, rec.style);
        const pts = computeConnectorPoints(
          nextStart,
          nextEnd,
          rec.style,
          nextStart.nodeId ? boxMap.get(nextStart.nodeId) : null,
          nextEnd.nodeId ? boxMap.get(nextEnd.nodeId) : null,
        )

        const cmds = buildConnectorCommands(pts)
        gesture.reconnectPreview = cmds

        elementMap
          .get(gesture.reconnectId)
          ?.setAttribute('d', cmds.map((c: any[]) => c.join(' ')).join(' '))
        drawSelection(latestState.selectedIds, zoomScale())
      }
      return
    }

    if (gesture.mode === 'marquee') {
      drawMarquee()
      return
    }

    // 頂点・制御点の移動プレビュー
    if (
      gesture.mode === 'vertex' &&
      gesture.vertexNodeId &&
      gesture.baseCommands &&
      gesture.cmdIndex !== undefined &&
      gesture.coordOffset !== undefined
    ) {
      const nextCommands = JSON.parse(JSON.stringify(gesture.baseCommands))
      const targetCmd = nextCommands[gesture.cmdIndex]
      const baseX = gesture.baseCommands[gesture.cmdIndex][gesture.coordOffset]
      const baseY = gesture.baseCommands[gesture.cmdIndex][gesture.coordOffset + 1]

      targetCmd[gesture.coordOffset] = Number((baseX + (pt.x - gesture.start.x)).toFixed(2))
      targetCmd[gesture.coordOffset + 1] = Number((baseY + (pt.y - gesture.start.y)).toFixed(2))

      // 閉じたパス（Z あり）の始点 M を動かした場合、終点が同じ座標なら連動して閉じる
      if (gesture.cmdIndex === 0 && nextCommands.at(-1)?.[0] === 'Z') {
        const prevEnd = nextCommands[nextCommands.length - 2]
        if (prevEnd && prevEnd.length >= 3) {
          const endXIdx = prevEnd.length - 2
          const endYIdx = prevEnd.length - 1
          const origPrevEnd = gesture.baseCommands[gesture.baseCommands.length - 2]
          if (
            Math.abs(origPrevEnd[endXIdx] - baseX) < 1e-3 &&
            Math.abs(origPrevEnd[endYIdx] - baseY) < 1e-3
          ) {
            prevEnd[endXIdx] = targetCmd[1]
            prevEnd[endYIdx] = targetCmd[2]
          }
        }
      }

      gesture.workingCommands = nextCommands
      elementMap
        .get(gesture.vertexNodeId)
        ?.setAttribute('d', nextCommands.map((c: any[]) => c.join(' ')).join(' '))
      drawVertexEditor(gesture.vertexNodeId, zoomScale())
      return
    }

    // 回転プレビュー（上方向を 0° 基準にして角度計算）
    if (gesture.mode === 'rotate') {
      const rad = Math.atan2(pt.y - gesture.originY, pt.x - gesture.originX)
      let deg = (rad * 180) / Math.PI + 90
      if (deg < 0) deg += 360
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15
      }
      gesture.angleDeg = deg % 360

      const rotTransform = `rotate(${gesture.angleDeg} ${gesture.originX} ${gesture.originY})`
      for (const id of gesture.ids) {
        const node = latestState.scene?.nodes?.find((n: any) => n.id === id)
        if (node?.kind === 'path') {
          elementMap.get(id)?.setAttribute('transform', rotTransform)
        }
      }
      drawSelection(latestState.selectedIds, zoomScale())
      return
    }

    gesture.dx = pt.x - gesture.start.x
    gesture.dy = pt.y - gesture.start.y

    if (gesture.mode === 'scale' && gesture.handleDir) {
      const dir = gesture.handleDir
      const { width, height } = gesture.bounds
      const minSize = 4

      let sx = 1
      let sy = 1

      if (dir.includes('e') && width > 0) {
        sx = Math.max(minSize / width, Math.min(100, (width + gesture.dx) / width))
      } else if (dir.includes('w') && width > 0) {
        sx = Math.max(minSize / width, Math.min(100, (width - gesture.dx) / width))
      }

      if (dir.includes('s') && height > 0) {
        sy = Math.max(minSize / height, Math.min(100, (height + gesture.dy) / height))
      } else if (dir.includes('n') && height > 0) {
        sy = Math.max(minSize / height, Math.min(100, (height - gesture.dy) / height))
      }

      const isCorner =
        (dir.includes('n') || dir.includes('s')) && (dir.includes('e') || dir.includes('w'))

      if (isCorner && e.shiftKey) {
        const s = Math.max(sx, sy)
        sx = s
        sy = s
        gesture.uniform = true
      } else {
        gesture.uniform = isCorner && Math.abs(sx - sy) < 1e-4
      }

      gesture.scaleX = sx
      gesture.scaleY = sy
    }
/*
    const transform =
      gesture.mode === 'translate'
        ? `translate(${gesture.dx} ${gesture.dy})`
        : `translate(${gesture.originX} ${gesture.originY}) scale(${gesture.scaleX} ${gesture.scaleY}) translate(${-gesture.originX} ${-gesture.originY})`

    for (const id of gesture.ids) {
      elementMap.get(id)?.setAttribute('transform', transform)
    }
    drawSelection(latestState.selectedIds, zoomScale())
*/
    if (gesture.mode === 'translate') {
      const transform = `translate(${gesture.dx} ${gesture.dy})`
      for (const id of gesture.ids) {
        elementMap.get(id)?.setAttribute('transform', transform)
      }
    } else {
      // リサイズ（scale）プレビュー：単一コンテナグループならヘッダ高さ・バッジ・文字サイズを維持してプレビュー
      const firstId = gesture.ids[0]
      const groupPrefix = firstId ? props.store.getGroupPrefix(firstId) : null
      const isSingleGroup =
        Boolean(groupPrefix) &&
        gesture.ids.length >= 2 &&
        gesture.ids.every(id => id.startsWith(groupPrefix!))

      const frameId = isSingleGroup
        ? gesture.ids.find(id =>
            ['body', 'zone', 'box', 'bg'].includes(
              id.replace(/^(grp-[a-z0-9-]+--)+/, ''),

            ),
          )
        : undefined
      const frameBox = frameId ? boxMap.get(frameId) : undefined

      if (isSingleGroup && frameBox) {
        const newX = gesture.originX + (frameBox.x - gesture.originX) * gesture.scaleX
        const newY = gesture.originY + (frameBox.y - gesture.originY) * gesture.scaleY
        const newW = frameBox.width * gesture.scaleX
        const dx = newX - frameBox.x
        const dy = newY - frameBox.y

        for (const id of gesture.ids) {
          const suffix = id.replace(/^(grp-[a-z0-9-]+--)+/, '')
          const node = latestState.scene?.nodes?.find((n: any) => n.id === id)

          if (['body', 'zone', 'box', 'bg'].includes(suffix)) {
            elementMap
              .get(id)
              ?.setAttribute(
                'transform',
                `translate(${gesture.originX} ${gesture.originY}) scale(${gesture.scaleX} ${gesture.scaleY}) translate(${-gesture.originX} ${-gesture.originY})`,
              )
          } else if (suffix === 'header' || suffix.startsWith('line')) {
            // 横幅だけ伸縮し、高さと上部Y位置を維持
            elementMap
              .get(id)
              ?.setAttribute(
                'transform',
                `translate(${newX} ${newY}) scale(${gesture.scaleX} 1) translate(${-frameBox.x} ${-frameBox.y})`,
              )
          } else if (node?.kind === 'text' && node.anchor === 'middle') {
            const textDx = newX + newW / 2 - node.x
            elementMap.get(id)?.setAttribute('transform', `translate(${textDx} ${dy})`)
          } else {
            // バッジ・左揃えテキストはサイズを変えず位置だけ追従
            elementMap.get(id)?.setAttribute('transform', `translate(${dx} ${dy})`)
          }
        }
      } else {
        const transform = `translate(${gesture.originX} ${gesture.originY}) scale(${gesture.scaleX} ${gesture.scaleY}) translate(${-gesture.originX} ${-gesture.originY})`
        for (const id of gesture.ids) {
          elementMap.get(id)?.setAttribute('transform', transform)
        }
      }
    }
    drawSelection(latestState.selectedIds, zoomScale())


  }

  const onPointerUp = (e: PointerEvent) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return
    const completed = gesture
    if (scrollContainer.hasPointerCapture(e.pointerId)) {
      scrollContainer.releasePointerCapture(e.pointerId)
    }
    gesture = null

    if (completed.mode === 'connect') {
      const cMode = props.store.connectorMode()
      if (cMode && completed.moved && completed.connStart && completed.connEnd) {
        props.store.addConnector(cMode, completed.connStart, completed.connEnd)
      } else {
        drawSelection(latestState.selectedIds, zoomScale())
      }
      return
    }

    if (completed.mode === 'reconnect') {
      if (
        completed.moved &&
        completed.reconnectId &&
        completed.reconnectEnd &&
        completed.reconnectEndpoint
      ) {
        props.store.updateConnectorEndpoint(
          completed.reconnectId,
          completed.reconnectEnd,
          completed.reconnectEndpoint,
        )
      } else {
        drawSelection(latestState.selectedIds, zoomScale())
      }
      return
    }

    if (completed.mode === 'waypoint') {
      if (completed.moved && completed.waypointConnId && completed.workingWaypoints) {
        props.store.updateConnectorWaypoints(completed.waypointConnId, completed.workingWaypoints)
      } else {
        drawSelection(latestState.selectedIds, zoomScale())
      }
      return
    }

    if (completed.mode === 'marquee') {
      if (!completed.moved) {
        drawSelection(latestState.selectedIds, zoomScale())
        return
      }

      const selX = Math.min(completed.start.x, completed.current.x)
      const selY = Math.min(completed.start.y, completed.current.y)
      const selW = Math.abs(completed.current.x - completed.start.x)
      const selH = Math.abs(completed.current.y - completed.start.y)

      const nextSelected = new Set<string>(completed.initialSelected)
      for (const [id, box] of boxMap) {
        const intersects =
          box.x <= selX + selW &&
          box.x + box.width >= selX &&
          box.y <= selY + selH &&
          box.y + box.height >= selY
        if (intersects) {
          nextSelected.add(id)
        }
      }

      props.store.selectObject(null)
      for (const id of nextSelected) {
        props.store.selectObject(id, true)
      }
      drawSelection(nextSelected, zoomScale())
      return
    }

    if (!completed.moved) {
      drawSelection(latestState.selectedIds, zoomScale())
      return
    }

    if (completed.mode === 'vertex' && completed.vertexNodeId && completed.workingCommands) {
      props.store.edit([
        {
          type: 'setCommands',
          id: completed.vertexNodeId,
          commands: completed.workingCommands,
        },
      ])
      return
    }

    if (completed.mode === 'rotate') {
      const pathIds = completed.ids.filter(id => {
        const node = latestState.scene?.nodes?.find((n: any) => n.id === id)
        return node?.kind === 'path'
      })
      if (pathIds.length && Math.abs(completed.angleDeg) > 0.01) {
        props.store.edit([
          {
            type: 'rotate',
            ids: pathIds,
            originX: completed.originX,
            originY: completed.originY,
            angle: completed.angleDeg,
          },
        ])
      } else {
        drawSelection(latestState.selectedIds, zoomScale())
      }
      return
    }


    if (completed.mode === 'translate') {
      props.store.edit([
        {
          type: 'translate',
          ids: completed.ids,
          dx: completed.dx,
          dy: completed.dy,
        },
      ])

    } else {
      const firstId = completed.ids[0]
      const groupPrefix = firstId ? props.store.getGroupPrefix(firstId) : null
      const isSingleGroup =
        Boolean(groupPrefix) &&
        completed.ids.length >= 2 &&
        completed.ids.every(id => id.startsWith(groupPrefix!))

      if (isSingleGroup && latestState.scene?.nodes) {
        const groupNodes = latestState.scene.nodes.filter((n: any) =>
          String(n.id).startsWith(groupPrefix!),
        )
        const containerOps = buildContainerResizeOps({
          groupNodes,
          boxes: boxMap,
          originX: completed.originX,
          originY: completed.originY,
          scaleX: completed.scaleX,
          scaleY: completed.scaleY,
        })
        if (containerOps && containerOps.length > 0) {
          props.store.edit(containerOps)
          return
        }
      }

      if (completed.uniform) {
        props.store.edit([
          {
            type: 'scale',
            ids: completed.ids,
            originX: completed.originX,
            originY: completed.originY,
            scale: completed.scaleX,
          },
        ])
      } else {
        props.store.edit([
          {
            type: 'scaleXY',
            ids: completed.ids,
            originX: completed.originX,
            originY: completed.originY,
            scaleX: completed.scaleX,
            scaleY: completed.scaleY,
          },
        ])
      }
    }




  }

  return (
    <div
      ref={scrollContainer}
      class="canvas-scroll"
      onPointerDown={e => {
        if ((e.target as HTMLElement)?.closest('.inline-text-editor')) return
        onPointerDown(e)
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      <div class="slide-mat">
        <div ref={slideSurface} class="slide-surface" tabIndex={0} />
        <Show when={editingText()}>
          <input
            ref={inlineInputRef}
            type="text"
            class="inline-text-editor"
            value={editingText()!.value}
            style={{
              left: `${editingText()!.left}px`,
              top: `${editingText()!.top}px`,
              width: `${editingText()!.width}px`,
              height: `${editingText()!.height}px`,
              'font-size': `${editingText()!.fontSize}px`,
              'font-family': editingText()!.fontFamily,
              'font-weight': String(editingText()!.fontWeight),
              'font-style': editingText()!.fontStyle,
              color: editingText()!.color,
              'background-color': isLightHex(editingText()!.color) ? '#1e293b' : '#ffffff',
              'text-align':
                editingText()!.anchor === 'middle'
                  ? 'center'
                  : editingText()!.anchor === 'end'
                    ? 'right'
                    : 'left',
            }}
            onInput={e => {
              const val = e.currentTarget.value
              setEditingText(prev => (prev ? { ...prev, value: val } : null))
            }}
            onBlur={() => commitTextEdit()}
            onKeyDown={e => {
              if (e.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                commitTextEdit()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setEditingText(null)
              }
            }}
          />
        </Show>
      </div>
    </div>
  )
}
