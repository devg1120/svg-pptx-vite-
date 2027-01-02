export interface BoxBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface NodePortPoint {
  port: PortSide
  t: number
  x: number
  y: number
}

export interface LineSegment {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface LabelPlacement {
  x: number
  y: number
  /** その地点での線の進行角度（ラジアン） */
  angle: number
}

export function resolvePortPosition(
  box: BoxBounds,
  port: PortSide,
  t = 0.5,
): { x: number; y: number } {
  const ratio = Number.isFinite(t) ? Math.max(0.05, Math.min(0.95, t)) : 0.5
  switch (port) {
    case 'top':
      return { x: box.x + box.width * ratio, y: box.y }
    case 'right':
      return { x: box.x + box.width, y: box.y + box.height * ratio }
    case 'bottom':
      return { x: box.x + box.width * ratio, y: box.y + box.height }
    case 'left':
      return { x: box.x, y: box.y + box.height * ratio }
  }
}


export type PortSide = 'top' | 'right' | 'bottom' | 'left'
export type ConnectorStyle = 'straight' | 'elbow' | 'curved'
export type ArrowHeadStyle = 'none' | 'arrow' | 'triangle' | 'diamond' | 'circle'



export interface ConnectorEndpoint {
  nodeId: string | null // null の場合は自由座標に配置
  port: PortSide
  t?: number // 辺上の相対位置 (0〜1、デフォルト 0.5 = 中央)
  x: number
  y: number
}


export interface ConnectorRecord {
  id: string
  style: ConnectorStyle
  start: ConnectorEndpoint
  end: ConnectorEndpoint
  startArrow?: ArrowHeadStyle
  endArrow?: ArrowHeadStyle
  labelId?: string
  labelBg?: boolean
  labelBgId?: string
  manualRoute?: boolean
  waypoints?: [number, number][]
}


// 曲線コネクター（3次ベジェ）の制御点 c1, c2 と t=0.5 中央点を計算
export function computeCurvedBezier(
  start: ConnectorEndpoint,
  end: ConnectorEndpoint,
): {
  p0: [number, number]
  c1: [number, number]
  c2: [number, number]
  p3: [number, number]
  mid: { x: number; y: number }
} {
  const sx = start.x
  const sy = start.y
  const ex = end.x
  const ey = end.y
  const dist = Math.hypot(ex - sx, ey - sy)
  const handleLen = Math.max(36, Math.min(180, dist * 0.45))

  const [sdx, sdy] = sideDir(start.port)
  const [edx, edy] = sideDir(end.port)

  const c1: [number, number] = [
    Number((sx + sdx * handleLen).toFixed(2)),
    Number((sy + sdy * handleLen).toFixed(2)),
  ]
  const c2: [number, number] = [
    Number((ex + edx * handleLen).toFixed(2)),
    Number((ey + edy * handleLen).toFixed(2)),
  ]

  // 3次ベジェの t=0.5 における厳密座標: 0.125*P0 + 0.375*C1 + 0.375*C2 + 0.125*P3
  const midX = 0.125 * sx + 0.375 * c1[0] + 0.375 * c2[0] + 0.125 * ex
  const midY = 0.125 * sy + 0.375 * c1[1] + 0.375 * c2[1] + 0.125 * ey

  return {
    p0: [sx, sy],
    c1,
    c2,
    p3: [ex, ey],
    mid: { x: Number(midX.toFixed(2)), y: Number(midY.toFixed(2)) },
  }
}



// 折れ線経由点配列の総延長の中央地点（50%地点）の座標と線の角度を算出
export function getRouteMidPlacement(points: [number, number][]): LabelPlacement {
  if (!points.length) return { x: 0, y: 0, angle: 0 }
  if (points.length === 1) return { x: points[0][0], y: points[0][1], angle: 0 }

  const segLengths: number[] = []
  let total = 0
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
    segLengths.push(len)
    total += len
  }

  if (total <= 0.001) {
    return { x: points[0][0], y: points[0][1], angle: 0 }
  }

  const half = total / 2
  let acc = 0
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i]
    if (acc + segLen >= half && segLen > 0) {
      const ratio = (half - acc) / segLen
      const dx = points[i + 1][0] - points[i][0]
      const dy = points[i + 1][1] - points[i][1]
      const x = points[i][0] + dx * ratio
      const y = points[i][1] + dy * ratio
      return {
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        angle: Math.atan2(dy, dx),
      }
    }
    acc += segLen
  }

  const last = points[points.length - 1]
  return { x: last[0], y: last[1], angle: 0 }
}

// コネクター全体（直線・カギ線・曲線）の正確な中央座標と線の角度を取得
export function resolveConnectorLabelPlacement(
  rec: ConnectorRecord,
  points: [number, number][],
): LabelPlacement {
  if (rec.style === 'curved') {
    const { p0, c1, c2, p3, mid } = computeCurvedBezier(rec.start, rec.end)
    // 3次ベジェ t=0.5 での接線ベクトル: 0.75 * (-P0 - C1 + C2 + P3)
    const tx = -p0[0] - c1[0] + c2[0] + p3[0]
    const ty = -p0[1] - c1[1] + c2[1] + p3[1]
    return {
      x: mid.x,
      y: mid.y,
      angle: Math.atan2(ty, tx),
    }
  }
  return getRouteMidPlacement(points)
}

export function resolveConnectorLabelMidpoint(
  rec: ConnectorRecord,
  points: [number, number][],
): { x: number; y: number } {
  const p = resolveConnectorLabelPlacement(rec, points)
  return { x: p.x, y: p.y }
}

export function getRouteMidpoint(points: [number, number][]): {
  x: number
  y: number
} {
  const p = getRouteMidPlacement(points)
  return { x: p.x, y: p.y }
}

/*
// コネクター全体（直線・カギ線・曲線）の正確な中央座標を取得
export function resolveConnectorLabelMidpoint(
  rec: ConnectorRecord,
  points: [number, number][],
): { x: number; y: number } {
  if (rec.style === 'curved') {
    return computeCurvedBezier(rec.start, rec.end).mid
  }
  return getRouteMidpoint(points)
}

// 折れ線経由点配列の総延長のちょうど中央（50%地点）座標を算出
export function getRouteMidpoint(points: [number, number][]): {
  x: number
  y: number
} {
  if (!points.length) return { x: 0, y: 0 }
  if (points.length === 1) return { x: points[0][0], y: points[0][1] }

  const segLengths: number[] = []
  let total = 0
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
    segLengths.push(len)
    total += len
  }

  if (total <= 0.001) {
    return { x: points[0][0], y: points[0][1] }
  }

  const half = total / 2
  let acc = 0
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i]
    if (acc + segLen >= half && segLen > 0) {
      const ratio = (half - acc) / segLen
      const x = points[i][0] + (points[i + 1][0] - points[i][0]) * ratio
      const y = points[i][1] + (points[i + 1][1] - points[i][1]) * ratio
      return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) }
    }
    acc += segLen
  }

  const last = points[points.length - 1]
  return { x: last[0], y: last[1] }
}
*/

// 端点座標 tip と進行角度 angle（外側へ向かう方向）に応じて矢印・菱形・丸のコマンドを追加
function appendMarkerCommands(
  commands: any[][],
  tip: [number, number],
  angle: number,
  style: ArrowHeadStyle,
  size: number,
) {
  if (!style || style === 'none') return

  const spread = Math.PI / 6.5
  const ax1 = Number((tip[0] - size * Math.cos(angle - spread)).toFixed(2))
  const ay1 = Number((tip[1] - size * Math.sin(angle - spread)).toFixed(2))
  const ax2 = Number((tip[0] - size * Math.cos(angle + spread)).toFixed(2))
  const ay2 = Number((tip[1] - size * Math.sin(angle + spread)).toFixed(2))

  if (style === 'arrow') {
    commands.push(['M', ax1, ay1], ['L', tip[0], tip[1]], ['L', ax2, ay2])
    return
  }

  if (style === 'triangle') {
    commands.push(['M', tip[0], tip[1]], ['L', ax1, ay1], ['L', ax2, ay2], ['Z'])
    return
  }

  if (style === 'diamond') {
    const backX = Number((tip[0] - size * 1.45 * Math.cos(angle)).toFixed(2))
    const backY = Number((tip[1] - size * 1.45 * Math.sin(angle)).toFixed(2))
    const midX = (tip[0] + backX) / 2
    const midY = (tip[1] + backY) / 2
    const halfW = size * 0.45
    const perpX = -Math.sin(angle) * halfW
    const perpY = Math.cos(angle) * halfW

    commands.push(
      ['M', tip[0], tip[1]],
      ['L', Number((midX + perpX).toFixed(2)), Number((midY + perpY).toFixed(2))],
      ['L', backX, backY],
      ['L', Number((midX - perpX).toFixed(2)), Number((midY - perpY).toFixed(2))],
      ['Z'],
    )
    return
  }

  if (style === 'circle') {
    const r = size * 0.36
    const cx = tip[0] - r * Math.cos(angle)
    const cy = tip[1] - r * Math.sin(angle)
    const k = 0.55228475 * r

    commands.push(
      ['M', Number((cx + r).toFixed(2)), Number(cy.toFixed(2))],
      [
        'C',
        Number((cx + r).toFixed(2)),
        Number((cy + k).toFixed(2)),
        Number((cx + k).toFixed(2)),
        Number((cy + r).toFixed(2)),
        Number(cx.toFixed(2)),
        Number((cy + r).toFixed(2)),
      ],
      [
        'C',
        Number((cx - k).toFixed(2)),
        Number((cy + r).toFixed(2)),
        Number((cx - r).toFixed(2)),
        Number((cy + k).toFixed(2)),
        Number((cx - r).toFixed(2)),
        Number(cy.toFixed(2)),
      ],
      [
        'C',
        Number((cx - r).toFixed(2)),
        Number((cy - k).toFixed(2)),
        Number((cx - k).toFixed(2)),
        Number((cy - r).toFixed(2)),
        Number(cx.toFixed(2)),
        Number((cy - r).toFixed(2)),
      ],
      [
        'C',
        Number((cx + k).toFixed(2)),
        Number((cy - r).toFixed(2)),
        Number((cx + r).toFixed(2)),
        Number((cy - k).toFixed(2)),
        Number((cx + r).toFixed(2)),
        Number(cy.toFixed(2)),
      ],
      ['Z'],
    )
  }
}

// 図形のバウンディングボックスから上下左右の各辺 N 個ずつの均等接続ポートリストを計算
export function getNodePortsList(box: BoxBounds, countPerSide = 1): NodePortPoint[] {
  const n = Math.max(1, Math.min(12, Math.floor(countPerSide || 1)))
  const result: NodePortPoint[] = []
  for (const side of ['top', 'right', 'bottom', 'left'] as PortSide[]) {
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1)
      const pos = resolvePortPosition(box, side, t)
      result.push({ port: side, t, x: pos.x, y: pos.y })
    }
  }
  return result
}

// 指定座標から最も近い図形ポートを threshold 以内で検索
export function findNearestPort(
  pt: { x: number; y: number },
  boxes: Map<string, BoxBounds>,
  excludeIds: Set<string>,
  threshold = 22,
  portCounts?: Record<string, number>,
): { nodeId: string; port: PortSide; t: number; x: number; y: number } | null {
  let best: {
    nodeId: string
    port: PortSide
    t: number
    x: number
    y: number
    dist: number
  } | null = null

  for (const [nodeId, box] of boxes.entries()) {
    if (excludeIds.has(nodeId)) continue
    const count = portCounts?.[nodeId] ?? 1
    const ports = getNodePortsList(box, count)
    for (const p of ports) {
      const dist = Math.hypot(pt.x - p.x, pt.y - p.y)
      if (dist <= threshold && (!best || dist < best.dist)) {
        best = { nodeId, port: p.port, t: p.t, x: p.x, y: p.y, dist }
      }
    }
  }

  return best
    ? {
        nodeId: best.nodeId,
        port: best.port,
        t: best.t,
        x: best.x,
        y: best.y,
      }
    : null
}

// コネクターの経由点配列から線分リストを抽出
export function extractSegments(points: [number, number][]): LineSegment[] {
  const segs: LineSegment[] = []
  for (let i = 0; i < points.length - 1; i++) {
    segs.push({
      x1: points[i][0],
      y1: points[i][1],
      x2: points[i + 1][0],
      y2: points[i + 1][1],
    })
  }
  return segs
}

// 図形のバウンディングボックスから上下左右の4接続ポート座標を計算
export function getNodePorts(box: BoxBounds): Record<PortSide, { x: number; y: number }> {
  return {
    top: { x: box.x + box.width / 2, y: box.y },
    right: { x: box.x + box.width, y: box.y + box.height / 2 },
    bottom: { x: box.x + box.width / 2, y: box.y + box.height },
    left: { x: box.x, y: box.y + box.height / 2 },
  }
}

// ポートの向きに応じた外向き単位ベクトル
function sideDir(side: PortSide): [number, number] {
  switch (side) {
    case 'top':
      return [0, -1]
    case 'right':
      return [1, 0]
    case 'bottom':
      return [0, 1]
    case 'left':
      return [-1, 0]
  }
}

// 手動中継点（manualRoute）が有効な場合は、始点・終点と接続しつつ直角を維持した経由点配列を返す
export function resolveConnectorRoutePoints(
  rec: ConnectorRecord,
  startBox?: BoxBounds | null,
  endBox?: BoxBounds | null,
  obstacleBoxes: BoxBounds[] = [],
): [number, number][] {
  if (
    rec.style === 'elbow' &&
    rec.manualRoute &&
    Array.isArray(rec.waypoints) &&
    rec.waypoints.length >= 2
  ) {
    const pts: [number, number][] = rec.waypoints.map(p => [p[0], p[1]])
    const sx = rec.start.x
    const sy = rec.start.y
    const ex = rec.end.x
    const ey = rec.end.y

    // 始点・終点の移動に合わせて直角を維持しつつ追従
    pts[0] = [sx, sy]
    if (pts.length >= 3) {
      const startHorizontal = rec.start.port === 'left' || rec.start.port === 'right'
      if (startHorizontal) {
        pts[1] = [pts[1][0], sy]
      } else {
        pts[1] = [sx, pts[1][1]]
      }
    }

    const lastIdx = pts.length - 1
    pts[lastIdx] = [ex, ey]
    if (pts.length >= 3) {
      const endHorizontal = rec.end.port === 'left' || rec.end.port === 'right'
      if (endHorizontal) {
        pts[lastIdx - 1] = [pts[lastIdx - 1][0], ey]
      } else {
        pts[lastIdx - 1] = [ex, pts[lastIdx - 1][1]]
      }
    }

    return pts
  }

  //return computeConnectorPoints(rec.start, rec.end, rec.style, startBox, endBox)
  return computeConnectorPoints(rec.start, rec.end, rec.style, startBox, endBox, obstacleBoxes)
}

// 直線またはカギ線（直角折れ線）の経由点リストを生成（近接配置・全16パターン完全回避）
export function computeConnectorPoints(
  start: ConnectorEndpoint,
  end: ConnectorEndpoint,
  style: ConnectorStyle,
  startBox?: BoxBounds | null,
  endBox?: BoxBounds | null,
  obstacleBoxes: BoxBounds[] = [],
): [number, number][] {
  const sx = start.x
  const sy = start.y
  const ex = end.x
  const ey = end.y

  if (style === 'straight') {
    return [
      [sx, sy],
      [ex, ey],
    ]
  }

  const baseMargin = 24
  const minMargin = 6
  const [sdx, sdy] = sideDir(start.port)
  const [edx, edy] = sideDir(end.port)

  // 相手図形に突き刺さらないよう脱出距離 margin1 / margin2 を自動調整
  const calcSafeMargin = (
    px: number,
    py: number,
    dx: number,
    dy: number,
    otherBox?: BoxBounds | null,
  ) => {
    if (!otherBox || otherBox.width <= 0 || otherBox.height <= 0) {
      return baseMargin
    }
    const pad = 4
    const oLeft = otherBox.x - pad
    const oRight = otherBox.x + otherBox.width + pad
    const oTop = otherBox.y - pad
    const oBottom = otherBox.y + otherBox.height + pad

    if (dx > 0 && py >= oTop && py <= oBottom && px <= oLeft) {
      return Math.max(minMargin, Math.min(baseMargin, (oLeft - px) * 0.5))
    }
    if (dx < 0 && py >= oTop && py <= oBottom && px >= oRight) {
      return Math.max(minMargin, Math.min(baseMargin, (px - oRight) * 0.5))
    }
    if (dy > 0 && px >= oLeft && px <= oRight && py <= oTop) {
      return Math.max(minMargin, Math.min(baseMargin, (oTop - py) * 0.5))
    }
    if (dy < 0 && px >= oLeft && px <= oRight && py >= oBottom) {
      return Math.max(minMargin, Math.min(baseMargin, (py - oBottom) * 0.5))
    }
    return baseMargin
  }

  //const m1 = calcSafeMargin(sx, sy, sdx, sdy, endBox)
  //const m2 = calcSafeMargin(ex, ey, edx, edy, startBox)
  const tOffset1 = ((start.t ?? 0.5) - 0.5) * 28
  const tOffset2 = ((end.t ?? 0.5) - 0.5) * 28

  const m1 = Math.max(minMargin, calcSafeMargin(sx, sy, sdx, sdy, endBox) + tOffset1)
  const m2 = Math.max(minMargin, calcSafeMargin(ex, ey, edx, edy, startBox) - tOffset2)


  const p1: [number, number] = [sx + sdx * m1, sy + sdy * m1]
  const p2: [number, number] = [ex + edx * m2, ey + edy * m2]

  // 障害物となる2つの図形の外枠（実寸 + わずかな余白）
  const pad = 6
  const sRect =
    startBox && startBox.width > 0 && startBox.height > 0
      ? {
          left: startBox.x - pad,
          right: startBox.x + startBox.width + pad,
          top: startBox.y - pad,
          bottom: startBox.y + startBox.height + pad,
        }
      : null

  const eRect =
    endBox && endBox.width > 0 && endBox.height > 0
      ? {
          left: endBox.x - pad,
          right: endBox.x + endBox.width + pad,
          top: endBox.y - pad,
          bottom: endBox.y + endBox.height + pad,
        }
      : null


/*
  // 障害物となる図形の外枠（始点・終点 ＋ 経路上にある他の図形）
  const toRect = (b: BoxBounds) => ({
    left: b.x - pad,
    right: b.x + b.width + pad,
    top: b.y - pad,
    bottom: b.y + b.height + pad,
  })
*/

/*
  // 障害物となる図形の外枠（始点・終点 ＋ 経路上にある他の図形・コンテナ）
  // コンテナ等の大きな枠を迂回する際は、線上のラベルが枠線に接触しないよう広めの余白(32px)を確保
  const toRect = (b: BoxBounds) => {
    const isLargeContainer = b.width >= 200 || b.height >= 130
    const extraPad = isLargeContainer ? 62 : pad
    return {
      left: b.x - extraPad,
      right: b.x + b.width + extraPad,
      top: b.y - extraPad,
      bottom: b.y + b.height + extraPad,
    }
  }
*/
  // 障害物となる図形の外枠（始点・終点 ＋ 経路上にある他の図形・コンテナ）
  // コンテナ等の大きな枠を迂回する際は広めの余白(52px)を確保しつつ、始点・終点を飲み込まないよう自動調整
/*
  const toRect = (b: BoxBounds) => {
    const isLargeContainer = b.width >= 200 || b.height >= 130
    let topPad = isLargeContainer ? 52 : pad
    let bottomPad = isLargeContainer ? 52 : pad
    let leftPad = isLargeContainer ? 32 : pad
    let rightPad = isLargeContainer ? 32 : pad
*/
  const toRect = (b: BoxBounds) => {
    const isLargeContainer = b.width >= 200 || b.height >= 130
    const baseObstaclePad = isLargeContainer ? 52 : 18
    let topPad = baseObstaclePad
    let bottomPad = baseObstaclePad
    let leftPad = isLargeContainer ? 32 : 14
    let rightPad = isLargeContainer ? 32 : 14

    // 拡大した余白が始点・終点の座標を飲み込んでルート候補が消えるのを防止
    if (sy < b.y) topPad = Math.min(topPad, Math.max(pad, b.y - sy - 8))
    if (ey < b.y) topPad = Math.min(topPad, Math.max(pad, b.y - ey - 8))
    if (sy > b.y + b.height) bottomPad = Math.min(bottomPad, Math.max(pad, sy - (b.y + b.height) - 8))
    if (ey > b.y + b.height) bottomPad = Math.min(bottomPad, Math.max(pad, ey - (b.y + b.height) - 8))
    if (sx < b.x) leftPad = Math.min(leftPad, Math.max(pad, b.x - sx - 8))
    if (ex < b.x) leftPad = Math.min(leftPad, Math.max(pad, b.x - ex - 8))
    if (sx > b.x + b.width) rightPad = Math.min(rightPad, Math.max(pad, sx - (b.x + b.width) - 8))
    if (ex > b.x + b.width) rightPad = Math.min(rightPad, Math.max(pad, ex - (b.x + b.width) - 8))

    return {
      left: b.x - leftPad,
      right: b.x + b.width + rightPad,
      top: b.y - topPad,
      bottom: b.y + b.height + bottomPad,
    }
  }




  const boxes = [sRect, eRect].filter(Boolean) as {
    left: number
    right: number
    top: number
    bottom: number
  }[]

  for (const ob of obstacleBoxes) {
    if (ob.width <= 0 || ob.height <= 0) continue
    // すでに sRect / eRect に含まれるものや、始点・終点を内包する親コンテナは除外
    const isStartOrEnd =
      (startBox && Math.abs(ob.x - startBox.x) < 1 && Math.abs(ob.y - startBox.y) < 1) ||
      (endBox && Math.abs(ob.x - endBox.x) < 1 && Math.abs(ob.y - endBox.y) < 1)
    if (isStartOrEnd) continue

    const containsEndpoint =
      (sx > ob.x && sx < ob.x + ob.width && sy > ob.y && sy < ob.y + ob.height) ||
      (ex > ob.x && ex < ob.x + ob.width && ey > ob.y && ey < ob.y + ob.height)
    if (containsEndpoint) continue

    boxes.push(toRect(ob))
  }

  const hitsRect = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    b: { left: number; right: number; top: number; bottom: number },
  ) => {
    const minX = Math.min(ax, bx)
    const maxX = Math.max(ax, bx)
    const minY = Math.min(ay, by)
    const maxY = Math.max(ay, by)
    const eps = 0.5
    if (Math.abs(ay - by) < eps) {
      return ay > b.top + eps && ay < b.bottom - eps && maxX > b.left + eps && minX < b.right - eps
    }
    if (Math.abs(ax - bx) < eps) {
      return ax > b.left + eps && ax < b.right - eps && maxY > b.top + eps && minY < b.bottom - eps
    }
    return false
  }

  // 全区間（始点脱出・中間・終点進入）が図形を貫通しないか厳密チェック
  const validateRoute = (midPts: [number, number][]): [number, number][] | null => {
    const full: [number, number][] = [[sx, sy], p1, ...midPts, p2, [ex, ey]]

    // 始点ポートからの脱出線分 [sx, sy] -> p1 が相手図形(eRect)に刺さっていないか
    if (eRect && hitsRect(sx, sy, p1[0], p1[1], eRect)) return null
    // 終点ポートへの進入線分 p2 -> [ex, ey] が相手図形(sRect)に刺さっていないか
    if (sRect && hitsRect(p2[0], p2[1], ex, ey, sRect)) return null

    // 中間ルート全体がどちらの図形も横切らないか
    for (let i = 1; i < full.length - 2; i++) {
      for (const b of boxes) {
        if (hitsRect(full[i][0], full[i][1], full[i + 1][0], full[i + 1][1], b)) {
          return null
        }
      }
    }
    return full
  }

  const routeLength = (pts: [number, number][]) => {
    let len = 0
    for (let i = 0; i < pts.length - 1; i++) {
      len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
    }
    return len
  }

  const candX = new Set<number>([p1[0], p2[0], (p1[0] + p2[0]) / 2])
  const candY = new Set<number>([p1[1], p2[1], (p1[1] + p2[1]) / 2])

  for (const b of boxes) {
    candX.add(b.left - 8)
    candX.add(b.right + 8)
    candY.add(b.top - 8)
    candY.add(b.bottom + 8)
  }
  if (boxes.length === 2) {
    candX.add((boxes[0].right + boxes[1].left) / 2)
    candX.add((boxes[1].right + boxes[0].left) / 2)
    candY.add((boxes[0].bottom + boxes[1].top) / 2)
    candY.add((boxes[1].bottom + boxes[0].top) / 2)
  }

  const validRoutes: [number, number][][] = []

  // パターン1: 1回折れ（L字）
  const rL1 = validateRoute([[p2[0], p1[1]]])
  if (rL1) validRoutes.push(rL1)
  const rL2 = validateRoute([[p1[0], p2[1]]])
  if (rL2) validRoutes.push(rL2)

  // パターン2: 2回折れ（コの字 / Z字）
  for (const mx of candX) {
    const r = validateRoute([
      [mx, p1[1]],
      [mx, p2[1]],
    ])
    if (r) validRoutes.push(r)
  }
  for (const my of candY) {
    const r = validateRoute([
      [p1[0], my],
      [p2[0], my],
    ])
    if (r) validRoutes.push(r)
  }

  // パターン3: 3回折れ（反対側へ回り込むルート）
  for (const mx of candX) {
    for (const my of candY) {
      const r1 = validateRoute([
        [mx, p1[1]],
        [mx, my],
        [p2[0], my],
      ])
      if (r1) validRoutes.push(r1)

      const r2 = validateRoute([
        [p1[0], my],
        [mx, my],
        [mx, p2[1]],
      ])
      if (r2) validRoutes.push(r2)
    }
  }

  let bestRoute: [number, number][]
  if (validRoutes.length > 0) {
    validRoutes.sort((a, b) => routeLength(a) - routeLength(b))
    bestRoute = validRoutes[0]
  } else {
    bestRoute = [[sx, sy], p1, [p1[0], p2[1]], p2, [ex, ey]]
  }

  // 重複点および同一直線上の冗長点を整理
  const cleaned: [number, number][] = []
  for (const pt of bestRoute) {
    const prev = cleaned.at(-1)
    if (prev && Math.abs(prev[0] - pt[0]) < 0.5 && Math.abs(prev[1] - pt[1]) < 0.5) {
      continue
    }
    const nextPt: [number, number] = [Number(pt[0].toFixed(2)), Number(pt[1].toFixed(2))]
    if (cleaned.length >= 2) {
      const a = cleaned[cleaned.length - 2]
      const b = cleaned[cleaned.length - 1]
      const sameX = Math.abs(a[0] - b[0]) < 0.5 && Math.abs(b[0] - nextPt[0]) < 0.5
      const sameY = Math.abs(a[1] - b[1]) < 0.5 && Math.abs(b[1] - nextPt[1]) < 0.5
      if (sameX || sameY) {
        cleaned[cleaned.length - 1] = nextPt
        continue
      }
    }
    cleaned.push(nextPt)
  }
  return cleaned
}



export function buildConnectorCommands(
  points: [number, number][],
  arrowSize = 11,
  options?: {
    lineJump?: boolean
    otherSegments?: LineSegment[]
    jumpRadius?: number
    startArrow?: ArrowHeadStyle
    endArrow?: ArrowHeadStyle
    style?: ConnectorStyle
    start?: ConnectorEndpoint
    end?: ConnectorEndpoint
  },
): any[][] {
  const startArrow: ArrowHeadStyle = options?.startArrow ?? 'none'
  const endArrow: ArrowHeadStyle = options?.endArrow ?? 'arrow'

  // 曲線コネクター（3次ベジェ曲線）の場合
  if (options?.style === 'curved' && options.start && options.end) {
    const { p0, c1, c2, p3 } = computeCurvedBezier(options.start, options.end)
    const commands: any[][] = [
      ['M', p0[0], p0[1]],
      ['C', c1[0], c1[1], c2[0], c2[1], p3[0], p3[1]],
    ]
    if (startArrow !== 'none') {
      const refPt = Math.hypot(c1[0] - p0[0], c1[1] - p0[1]) > 0.5 ? c1 : p3
      const startAngle = Math.atan2(p0[1] - refPt[1], p0[0] - refPt[0])
      appendMarkerCommands(commands, p0, startAngle, startArrow, arrowSize)
    }
    if (endArrow !== 'none') {
      const refPt = Math.hypot(p3[0] - c2[0], p3[1] - c2[1]) > 0.5 ? c2 : p0
      const endAngle = Math.atan2(p3[1] - refPt[1], p3[0] - refPt[0])
      appendMarkerCommands(commands, p3, endAngle, endArrow, arrowSize)
    }
    return commands
  }

  if (points.length < 2) {
    return [
      ['M', 0, 0],
      ['L', 10, 0],
    ]
  }

  const lineJump = Boolean(options?.lineJump)
  const otherSegments = options?.otherSegments ?? []
  const r = options?.jumpRadius ?? 6
  // 半円を3次ベジェ曲線で近似する係数 (4/3 * tan(pi/8))
  const k = 0.55228475 * r

  const commands: any[][] = [['M', points[0][0], points[0][1]]]

  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i]
    const [x2, y2] = points[i + 1]
    const isHorizontal = Math.abs(y1 - y2) < 0.5 && Math.abs(x1 - x2) > r * 2.5

    if (lineJump && isHorizontal && otherSegments.length > 0) {
      const minX = Math.min(x1, x2)
      const maxX = Math.max(x1, x2)
      const y = y1
      const dir = x2 >= x1 ? 1 : -1

      // この水平線分と直交する他のコネクターの垂直線分を検索
      const jumpXs: number[] = []
      for (const seg of otherSegments) {
        const isOtherVertical = Math.abs(seg.x1 - seg.x2) < 0.5 && Math.abs(seg.y1 - seg.y2) > 1
        if (!isOtherVertical) continue

        const vx = seg.x1
        const vMinY = Math.min(seg.y1, seg.y2)
        const vMaxY = Math.max(seg.y1, seg.y2)

        // 端点や角に近すぎない交点のみを飛び越し対象にする
        if (vx > minX + r + 3 && vx < maxX - r - 3 && y > vMinY + 2 && y < vMaxY - 2) {
          jumpXs.push(vx)
        }
      }

      if (jumpXs.length > 0) {
        // 進行方向順にソートし、近接しすぎる交点を整理
        jumpXs.sort((a, b) => (dir === 1 ? a - b : b - a))
        const filteredXs: number[] = []
        for (const jx of jumpXs) {
          const last = filteredXs.at(-1)
          if (last === undefined || Math.abs(jx - last) > r * 2.2) {
            filteredXs.push(jx)
          }
        }

        for (const jx of filteredXs) {
          const startArcX = Number((jx - dir * r).toFixed(2))
          const endArcX = Number((jx + dir * r).toFixed(2))
          const topY = Number((y - r).toFixed(2))

          // 交点手前まで直線
          commands.push(['L', startArcX, y])
          // 上向きの半円ブリッジ（2つの3次ベジェ曲線で左右対称に描画）
          commands.push([
            'C',
            startArcX,
            Number((y - k).toFixed(2)),
            Number((jx - dir * k).toFixed(2)),
            topY,
            Number(jx.toFixed(2)),
            topY,
          ])
          commands.push([
            'C',
            Number((jx + dir * k).toFixed(2)),
            topY,
            endArcX,
            Number((y - k).toFixed(2)),
            endArcX,
            y,
          ])
        }
      }
    }

    commands.push(['L', x2, y2])
  }
  // 始点側マーカー（始点から外向きへの角度を算出）
  if (startArrow !== 'none') {
    const startTip = points[0]
    let nextPt = points[1]
    for (let i = 1; i < points.length; i++) {
      if (Math.hypot(points[i][0] - startTip[0], points[i][1] - startTip[1]) > 0.5) {
        nextPt = points[i]
        break
      }
    }
    const startAngle = Math.atan2(startTip[1] - nextPt[1], startTip[0] - nextPt[0])
    appendMarkerCommands(commands, startTip, startAngle, startArrow, arrowSize)
  }

  // 終点側マーカー（終点から外向きへの角度を算出）
  if (endArrow !== 'none') {
    const endTip = points[points.length - 1]
    let prevPt = points[points.length - 2]
    for (let i = points.length - 2; i >= 0; i--) {
      if (Math.hypot(endTip[0] - points[i][0], endTip[1] - points[i][1]) > 0.5) {
        prevPt = points[i]
        break
      }
    }
    const endAngle = Math.atan2(endTip[1] - prevPt[1], endTip[0] - prevPt[0])
    appendMarkerCommands(commands, endTip, endAngle, endArrow, arrowSize)
  }

  return commands
}

// path の commands から簡易バウンディングボックスを算出
export function computePathBox(commands: any[][]): BoxBounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const cmd of commands) {
    for (let i = 1; i < cmd.length; i += 2) {
      const x = Number(cmd[i])
      const y = Number(cmd[i + 1])
      if (Number.isFinite(x) && Number.isFinite(y)) {
        minX = Math.min(minX, x)
        minY = Math.min(minY, y)
        maxX = Math.max(maxX, x)
        maxY = Math.max(maxY, y)
      }
    }
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
