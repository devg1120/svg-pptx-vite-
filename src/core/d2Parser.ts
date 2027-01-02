import type {
  ArrowHeadStyle,
  ConnectorEndpoint,
  ConnectorRecord,
  ConnectorStyle,
  PortSide,
} from './connectorRouting'
import {
  buildConnectorCommands,
  computeConnectorPoints,
  getRouteMidPlacement,
} from './connectorRouting'
import { DIAGRAM_ICONS, buildDiagramIconNodeSvg, type DiagramIconKind } from './diagramIcons'

export interface D2NodeAst {
  key: string
  fullId: string
  label: string
  shape?: string
  icon?: string
  fill?: string
  stroke?: string
  strokeDash?: number
  children: Map<string, D2NodeAst>
}

export interface D2EdgeAst {
  from: string
  to: string
  arrow: '->' | '<-' | '<->' | '--'
  label?: string
  curved?: boolean
  straight?: boolean
}

export interface ParsedD2Graph {
  direction: 'right' | 'down'
  rootNodes: Map<string, D2NodeAst>
  edges: D2EdgeAst[]
}

// D2ライクテキストを構文解析して階層AST（ノード・コンテナ・エッジ）を構築
export function parseD2Source(source: string): ParsedD2Graph {
  let direction: 'right' | 'down' = 'right'
  const rootNodes = new Map<string, D2NodeAst>()
  const edges: D2EdgeAst[] = []

  const stripQuotes = (s: string) => s.trim().replace(/^(['"])(.*)\1$/, '$2')

  const getOrCreateNode = (
    scopeMap: Map<string, D2NodeAst>,
    prefix: string,
    key: string,
  ): D2NodeAst => {
    const cleanKey = key.trim()
    let node = scopeMap.get(cleanKey)
    if (!node) {
      const fullId = prefix ? `${prefix}.${cleanKey}` : cleanKey
      node = {
        key: cleanKey,
        fullId,
        label: cleanKey,
        children: new Map(),
      }
      scopeMap.set(cleanKey, node)
    }
    return node
  }

  // ドット区切りパス（例: subnet.api や aws.alb）を現在スコープ優先で辿ってノードを取得・生成
  const resolvePathNode = (
    currentScope: Map<string, D2NodeAst>,
    currentPrefix: string,
    rawPath: string,
  ): D2NodeAst => {
    const parts = rawPath
      .split('.')
      .map(p => p.trim())
      .filter(Boolean)
    if (parts.length === 1) {
      if (currentScope.has(parts[0])) {
        return currentScope.get(parts[0])!
      }
      if (rootNodes.has(parts[0])) {
        return rootNodes.get(parts[0])!
      }
      return getOrCreateNode(currentScope, currentPrefix, parts[0])
    }

    // 先頭パーツが現在のコンテナスコープ内にあれば、現在スコープを起点にする
    const useCurrentScope = currentScope.has(parts[0])
    let scope = useCurrentScope ? currentScope : rootNodes
    let prefix = useCurrentScope ? currentPrefix : ''
    let target!: D2NodeAst
    for (const part of parts) {
      target = getOrCreateNode(scope, prefix, part)
      prefix = target.fullId
      scope = target.children
    }
    return target
  }

  const lines = source.split(/\r?\n/)
  const scopeStack: { node: D2NodeAst | null; map: Map<string, D2NodeAst>; prefix: string }[] = [
    { node: null, map: rootNodes, prefix: '' },
  ]
  let activeEdge: D2EdgeAst | null = null

  for (const rawLine of lines) {
    // コメント除去（# 以降、ただし "#RRGGBB" のクォート内は保護）
    let line = ''
    let inQuote: string | null = null
    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i]
      if ((ch === '"' || ch === "'") && rawLine[i - 1] !== '\\') {
        inQuote = inQuote === ch ? null : ch
      }
      if (ch === '#' && !inQuote) break
      line += ch
    }
    line = line.trim()
    if (!line) continue

    // セミコロン区切り複数文にも対応
    const statements = line
      .split(';')
      .map(s => s.trim())
      .filter(Boolean)

    for (const stmt of statements) {
      if (stmt === '}') {
        if (activeEdge) {
          activeEdge = null
        } else if (scopeStack.length > 1) {
          scopeStack.pop()
        }
        continue
      }

      const top = scopeStack[scopeStack.length - 1]

      // 1. direction: right | down
      const dirMatch = stmt.match(/^direction\s*:\s*(right|down|left|up)$/i)
      if (dirMatch && scopeStack.length === 1) {
        const d = dirMatch[1].toLowerCase()
        direction = d === 'down' || d === 'up' ? 'down' : 'right'
        continue
      }

      // 2. ブロック内のプロパティ代入
      if (top.node || activeEdge) {
        const propMatch = stmt.match(/^([a-zA-Z0-9_.-]+)\s*:\s*(.+)$/)
        if (propMatch && !stmt.includes('->') && !stmt.includes('<-') && !stmt.includes('--')) {
          const propKey = propMatch[1].toLowerCase()
          const propVal = stripQuotes(propMatch[2])

          if (activeEdge) {
            if (propKey === 'label') activeEdge.label = propVal
            if (propKey === 'style.curved' && propVal === 'true') activeEdge.curved = true
            if (propKey === 'style.straight' && propVal === 'true') activeEdge.straight = true
            continue
          }

          if (top.node) {
            if (propKey === 'label') {
              top.node.label = propVal
              continue
            }
            if (propKey === 'shape') {
              top.node.shape = propVal.toLowerCase()
              continue
            }
            if (propKey === 'icon') {
              top.node.icon = propVal.toLowerCase()
              continue
            }
            if (propKey === 'style.fill') {
              top.node.fill = propVal
              continue
            }
            if (propKey === 'style.stroke') {
              top.node.stroke = propVal
              continue
            }
            if (propKey === 'style.stroke-dash') {
              top.node.strokeDash = Number(propVal) || 4
              continue
            }
          }
        }
      }

      // 3. エッジ定義（a -> b: Label { ... }）
      const edgeMatch = stmt.match(
        /^([a-zA-Z0-9_.-]+)\s*(<->|->|<-|--)\s*([a-zA-Z0-9_.-]+)(?:\s*:\s*([^{]+))?(\{)?$/,
      )
      if (edgeMatch) {
        const fromRaw = edgeMatch[1]
        const arrow = edgeMatch[2] as '->' | '<-' | '<->' | '--'
        const toRaw = edgeMatch[3]
        const rawLabel = edgeMatch[4] ? stripQuotes(edgeMatch[4]) : undefined
        const opensBlock = Boolean(edgeMatch[5])

        const fromNode = resolvePathNode(top.map, top.prefix, fromRaw)
        const toNode = resolvePathNode(top.map, top.prefix, toRaw)

        const edge: D2EdgeAst = {
          from: fromNode.fullId,
          to: toNode.fullId,
          arrow,
          ...(rawLabel ? { label: rawLabel } : {}),
        }
        edges.push(edge)
        if (opensBlock) {
          activeEdge = edge
        }
        continue
      }

      // 4. ノードまたはコンテナ定義（id: Label { ... } または id { ... }）
      const nodeMatch = stmt.match(/^([a-zA-Z0-9_-]+)(?:\s*:\s*([^{]+))?(\{)?$/)
      if (nodeMatch) {
        const key = nodeMatch[1]
        const rawLabel = nodeMatch[2] ? stripQuotes(nodeMatch[2]) : undefined
        const opensBlock = Boolean(nodeMatch[3])

        const node = getOrCreateNode(top.map, top.prefix, key)
        if (rawLabel) node.label = rawLabel

        if (opensBlock) {
          scopeStack.push({
            node,
            map: node.children,
            prefix: node.fullId,
          })
        }
      }
    }
  }

  return { direction, rootNodes, edges }
}
interface LayoutBox {
  id: string
  x: number
  y: number
  width: number
  height: number
  node: D2NodeAst
  primaryShapeId: string
}

const escXml = (s: string) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

// エッジの依存関係からトポロジカルランク（段数）を計算し、ノード・コンテナの相対座標を自動配置
function layoutD2Hierarchy(
  nodeMap: Map<string, D2NodeAst>,
  edges: D2EdgeAst[],
  direction: 'right' | 'down',
  pickFont: (text: string, family: string, weight: 400 | 700) => string,
  layoutBoxes: Map<string, LayoutBox>,
  svgFragments: string[],
  stamp: string,
  idxCounter: { val: number },
): { width: number; height: number; items: LayoutBox[] } {
  const nodes = [...nodeMap.values()]
  if (!nodes.length) return { width: 0, height: 0, items: [] }

  // 1. 子コンテナがあれば先に再帰レイアウトして必要サイズを確定
  const childLayouts = new Map<string, { width: number; height: number; items: LayoutBox[] }>()
  for (const n of nodes) {
    if (n.children.size > 0) {
      const sub = layoutD2Hierarchy(
        n.children,
        edges,
        direction,
        pickFont,
        layoutBoxes,
        svgFragments,
        stamp,
        idxCounter,
      )
      childLayouts.set(n.fullId, sub)
    }
  }

  // 2. 各ノードの標準サイズを決定
  const sizes = new Map<string, { w: number; h: number }>()
  for (const n of nodes) {
    const sub = childLayouts.get(n.fullId)
    if (sub) {
      const padX = 36
      const headerH = 52
      const padBottom = 32
      sizes.set(n.fullId, {
        w: Math.max(240, sub.width + padX * 2),
        h: Math.max(150, sub.height + headerH + padBottom),
      })
    } else if (n.icon || n.shape === 'cloud' || n.shape === 'person' || n.shape === 'queue') {
      sizes.set(n.fullId, { w: 128, h: 84 })
    } else if (n.shape === 'circle') {
      sizes.set(n.fullId, { w: 96, h: 96 })
    } else if (n.shape === 'diamond') {
      sizes.set(n.fullId, { w: 144, h: 92 })
    } else {
      const labelW = Math.max(132, n.label.length * 11 + 36)
      sizes.set(n.fullId, { w: labelW, h: 64 })
    }
  }

  // 3. エッジ方向に基づくランク（段）割り当て（最長パス法）
  const idSet = new Set(nodes.map(n => n.fullId))
  const rank = new Map<string, number>()
  for (const n of nodes) rank.set(n.fullId, 0)

  // 子孫ノードIDを親コンテナIDへ射影するヘルパー
  const mapToSibling = (fullId: string): string | null => {
    if (idSet.has(fullId)) return fullId
    for (const candidate of idSet) {
      if (fullId.startsWith(`${candidate}.`)) return candidate
    }
    return null
  }

  for (let iter = 0; iter < nodes.length; iter++) {
    let updated = false
    for (const e of edges) {
      const u = mapToSibling(e.arrow === '<-' ? e.to : e.from)
      const v = mapToSibling(e.arrow === '<-' ? e.from : e.to)
      if (!u || !v || u === v) continue
      const nextRank = (rank.get(u) ?? 0) + 1
      if (nextRank > (rank.get(v) ?? 0)) {
        rank.set(v, nextRank)
        updated = true
      }
    }
    if (!updated) break
  }

  // ランクごとにグループ化
  const layers = new Map<number, D2NodeAst[]>()
  for (const n of nodes) {
    const r = rank.get(n.fullId) ?? 0
    if (!layers.has(r)) layers.set(r, [])
    layers.get(r)!.push(n)
  }

  const sortedRanks = [...layers.keys()].sort((a, b) => a - b)
  const gapMain = 108
  const gapCross = 42

  // ノード配下のコンテナ入れ子深さ（1重=1, 2重=2...）を再帰的に算出
  const getContainerDepth = (n: D2NodeAst): number => {
    if (n.children.size === 0) return 0
    let maxChildDepth = 0
    for (const child of n.children.values()) {
      maxChildDepth = Math.max(maxChildDepth, getContainerDepth(child))
    }
    return 1 + maxChildDepth
  }

  // 横方向レイアウト時、同階層にあるコンテナの最大ネスト数 × 52px だけ外側ノードを下げて高さを揃える
  const maxContainerDepth =
    direction === 'right' ? Math.max(0, ...nodes.map(getContainerDepth)) : 0
  const headerOffsetCross = maxContainerDepth * 52

  // 各行（スロット）の標準サイズを算出し、高さの異なる図形（六角形64px / アイコン84px / ひし形92px）同士でも中心線が一直線に揃うようにする
  const nonContainerNodes = nodes.filter(n => n.children.size === 0)
  const standardCrossSize =
    nonContainerNodes.length > 0
      ? Math.max(
          ...nonContainerNodes.map(n =>
            direction === 'right' ? sizes.get(n.fullId)!.h : sizes.get(n.fullId)!.w,
          ),
        )
      : 0

  const placedItems: LayoutBox[] = []
  let cursorMain = 0
  let maxCross = 0

  for (const r of sortedRanks) {
    const group = layers.get(r)!
    let layerMaxMain = 0
    const isContainerRank = group.some(n => n.children.size > 0)
    let cursorCross = isContainerRank ? 0 : headerOffsetCross

    for (const n of group) {
      const sz = sizes.get(n.fullId)!
      const isLeaf = n.children.size === 0
      const rawCross = direction === 'right' ? sz.h : sz.w
      const slotCross = isLeaf ? Math.max(standardCrossSize, rawCross) : rawCross
      const centerPad = isLeaf ? Math.round((slotCross - rawCross) / 2) : 0

      const x = direction === 'right' ? cursorMain : cursorCross + centerPad
      const y = direction === 'right' ? cursorCross + centerPad : cursorMain

      const safeKey = n.fullId.replace(/[^a-zA-Z0-9_-]/g, '_')
      const groupPrefix = `grp-${stamp}-${idxCounter.val++}--`
      const primaryShapeId = `${groupPrefix}${safeKey}`

      placedItems.push({
        id: n.fullId,
        x,
        y,
        width: sz.w,
        height: sz.h,
        node: n,
        primaryShapeId,
      })

      if (direction === 'right') {
        layerMaxMain = Math.max(layerMaxMain, sz.w)
        cursorCross += slotCross + gapCross
      } else {
        layerMaxMain = Math.max(layerMaxMain, sz.h)
        cursorCross += slotCross + gapCross
      }
    }

    maxCross = Math.max(maxCross, Math.max(0, cursorCross - gapCross))
    cursorMain += layerMaxMain + gapMain
  }

  const totalW = direction === 'right' ? Math.max(0, cursorMain - gapMain) : maxCross
  const totalH = direction === 'right' ? maxCross : Math.max(0, cursorMain - gapMain)

  // 4. この階層での相対座標を layoutBoxes に登録（子・孫の絶対座標はルートからトップダウンで確定）
  for (const item of placedItems) {
    layoutBoxes.set(item.id, item)
  }

  return { width: totalW, height: totalH, items: placedItems }
}

// エッジの依存関係からトポロジカルランク（段数）を計算し、ノード・コンテナの相対座標を自動配置
function layoutD2Hierarchy___(
  nodeMap: Map<string, D2NodeAst>,
  edges: D2EdgeAst[],
  direction: 'right' | 'down',
  pickFont: (text: string, family: string, weight: 400 | 700) => string,
  layoutBoxes: Map<string, LayoutBox>,
  svgFragments: string[],
  stamp: string,
  idxCounter: { val: number },
): { width: number; height: number; items: LayoutBox[] } {
  const nodes = [...nodeMap.values()]
  if (!nodes.length) return { width: 0, height: 0, items: [] }

  // 1. 子コンテナがあれば先に再帰レイアウトして必要サイズを確定
  const childLayouts = new Map<string, { width: number; height: number; items: LayoutBox[] }>()
  for (const n of nodes) {
    if (n.children.size > 0) {
      const sub = layoutD2Hierarchy(
        n.children,
        edges,
        direction,
        pickFont,
        layoutBoxes,
        svgFragments,
        stamp,
        idxCounter,
      )
      childLayouts.set(n.fullId, sub)
    }
  }

  // 2. 各ノードの標準サイズを決定
  const sizes = new Map<string, { w: number; h: number }>()
  for (const n of nodes) {
    const sub = childLayouts.get(n.fullId)
    if (sub) {
      const padX = 36
      const headerH = 52
      const padBottom = 32
      sizes.set(n.fullId, {
        w: Math.max(240, sub.width + padX * 2),
        h: Math.max(150, sub.height + headerH + padBottom),
      })
    } else if (n.icon || n.shape === 'cloud' || n.shape === 'person' || n.shape === 'queue') {
      sizes.set(n.fullId, { w: 128, h: 84 })
    } else if (n.shape === 'circle') {
      sizes.set(n.fullId, { w: 96, h: 96 })
    } else if (n.shape === 'diamond') {
      sizes.set(n.fullId, { w: 144, h: 92 })
    } else {
      const labelW = Math.max(132, n.label.length * 11 + 36)
      sizes.set(n.fullId, { w: labelW, h: 64 })
    }
  }

  // 3. エッジ方向に基づくランク（段）割り当て（最長パス法）
  const idSet = new Set(nodes.map(n => n.fullId))
  const rank = new Map<string, number>()
  for (const n of nodes) rank.set(n.fullId, 0)

  // 子孫ノードIDを親コンテナIDへ射影するヘルパー
  const mapToSibling = (fullId: string): string | null => {
    if (idSet.has(fullId)) return fullId
    for (const candidate of idSet) {
      if (fullId.startsWith(`${candidate}.`)) return candidate
    }
    return null
  }

  for (let iter = 0; iter < nodes.length; iter++) {
    let updated = false
    for (const e of edges) {
      const u = mapToSibling(e.arrow === '<-' ? e.to : e.from)
      const v = mapToSibling(e.arrow === '<-' ? e.from : e.to)
      if (!u || !v || u === v) continue
      const nextRank = (rank.get(u) ?? 0) + 1
      if (nextRank > (rank.get(v) ?? 0)) {
        rank.set(v, nextRank)
        updated = true
      }
    }
    if (!updated) break
  }

  // ランクごとにグループ化
  const layers = new Map<number, D2NodeAst[]>()
  for (const n of nodes) {
    const r = rank.get(n.fullId) ?? 0
    if (!layers.has(r)) layers.set(r, [])
    layers.get(r)!.push(n)
  }
/*
  const sortedRanks = [...layers.keys()].sort((a, b) => a - b)
  const gapMain = 84
  const gapCross = 38

  // 横方向レイアウト時、同階層にヘッダ付きコンテナが存在する場合は
  // コンテナ外の通常ノードもヘッダ高さ(52px)分だけ下げて1行目の高さを揃える
  const hasHeaderContainerInScope =
    direction === 'right' && nodes.some(n => n.children.size > 0 && !n.strokeDash)
  const headerOffsetCross = hasHeaderContainerInScope ? 52 : 0

  const placedItems: LayoutBox[] = []
  let cursorMain = 0
  let maxCross = 0
*/
/*
  const sortedRanks = [...layers.keys()].sort((a, b) => a - b)
  const gapMain = 108
  const gapCross = 42

  // 横方向レイアウト時、同階層にコンテナ（ヘッダ付き・破線問わず）が存在する場合は
  // コンテナ外の通常ノードもコンテナ上部余白(52px)分だけ下げて1行目の高さを揃える
  const hasContainerInScope =
    direction === 'right' && nodes.some(n => n.children.size > 0)
  const headerOffsetCross = hasContainerInScope ? 52 : 0

  const placedItems: LayoutBox[] = []
  let cursorMain = 0
  let maxCross = 0
*/

  const sortedRanks = [...layers.keys()].sort((a, b) => a - b)
  const gapMain = 108
  const gapCross = 42

  // ノード配下のコンテナ入れ子深さ（1重=1, 2重=2...）を再帰的に算出
  const getContainerDepth = (n: D2NodeAst): number => {
    if (n.children.size === 0) return 0
    let maxChildDepth = 0
    for (const child of n.children.values()) {
      maxChildDepth = Math.max(maxChildDepth, getContainerDepth(child))
    }
    return 1 + maxChildDepth
  }

  // 横方向レイアウト時、同階層にあるコンテナの最大ネスト数 × 52px だけ外側ノードを下げて高さを揃える
  const maxContainerDepth =
    direction === 'right' ? Math.max(0, ...nodes.map(getContainerDepth)) : 0
  const headerOffsetCross = maxContainerDepth * 52

  const placedItems: LayoutBox[] = []
  let cursorMain = 0
  let maxCross = 0



  for (const r of sortedRanks) {
    const group = layers.get(r)!
    let layerMaxMain = 0
    const isContainerRank = group.some(n => n.children.size > 0)
    let cursorCross = isContainerRank ? 0 : headerOffsetCross

    for (const n of group) {
      const sz = sizes.get(n.fullId)!
      const x = direction === 'right' ? cursorMain : cursorCross
      const y = direction === 'right' ? cursorCross : cursorMain

      const safeKey = n.fullId.replace(/[^a-zA-Z0-9_-]/g, '_')
      const groupPrefix = `grp-${stamp}-${idxCounter.val++}--`
      const primaryShapeId = `${groupPrefix}${safeKey}`

      placedItems.push({
        id: n.fullId,
        x,
        y,
        width: sz.w,
        height: sz.h,
        node: n,
        primaryShapeId,
      })

      if (direction === 'right') {
        layerMaxMain = Math.max(layerMaxMain, sz.w)
        cursorCross += sz.h + gapCross
      } else {
        layerMaxMain = Math.max(layerMaxMain, sz.h)
        cursorCross += sz.w + gapCross
      }
    }

    maxCross = Math.max(maxCross, Math.max(0, cursorCross - gapCross))
    cursorMain += layerMaxMain + gapMain
  }

  const totalW = direction === 'right' ? Math.max(0, cursorMain - gapMain) : maxCross
  const totalH = direction === 'right' ? maxCross : Math.max(0, cursorMain - gapMain)

  // 4. この階層での相対座標を layoutBoxes に登録（子・孫の絶対座標はルートからトップダウンで確定）
  for (const item of placedItems) {
    layoutBoxes.set(item.id, item)
  }

  return { width: totalW, height: totalH, items: placedItems }
}
// パース済みD2グラフを完全なSVG文字列＋コネクター接続マップ（ConnectorRecord）へ変換
export function convertD2ToEditorData(
  source: string,
  pickFont: (text: string, family: string, weight: 400 | 700) => string,
): {
  svg: string
  connectors: Record<string, ConnectorRecord>
  nodePortCounts: Record<string, number>
} {
  const parsed = parseD2Source(source)
  const layoutBoxes = new Map<string, LayoutBox>()
  const svgFragments: string[] = []
  const stamp = Date.now().toString(36)
  const idxCounter = { val: 1 }

  const rootLayout = layoutD2Hierarchy(
    parsed.rootNodes,
    parsed.edges,
    parsed.direction,
    pickFont,
    layoutBoxes,
    svgFragments,
    stamp,
    idxCounter,
  )

  const padCanvas = 64
  const canvasW = Math.max(960, Math.round(rootLayout.width + padCanvas * 2))
  const canvasH = Math.max(540, Math.round(rootLayout.height + padCanvas * 2))

  // キャンバス中央へ全体センタリング
  const offsetX = Math.max(padCanvas, Math.round((canvasW - rootLayout.width) / 2))
  const offsetY = Math.max(padCanvas, Math.round((canvasH - rootLayout.height) / 2))

  // ルートから子・孫コンテナへトップダウンで絶対座標を確定
  const applyAbsolutePositions = (items: LayoutBox[], baseX: number, baseY: number) => {
    for (const item of items) {
      item.x += baseX
      item.y += baseY
      if (item.node.children.size > 0) {
        const childItems = [...item.node.children.values()]
          .map(ch => layoutBoxes.get(ch.fullId))
          .filter(Boolean) as LayoutBox[]
        applyAbsolutePositions(childItems, item.x + 36, item.y + 52)
      }
    }
  }
  applyAbsolutePositions(rootLayout.items, offsetX, offsetY)

  // 親コンテナが最背面、子要素が前面になるよう深さ（ドット数）昇順でSVG要素を生成
  const sortedBoxes = [...layoutBoxes.values()].sort(
    (a, b) => a.id.split('.').length - b.id.split('.').length,
  )

  const containerFragments: string[] = []
  const nodeFragments: string[] = []

  for (const box of sortedBoxes) {
    const n = box.node
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const groupPrefix = `grp-${stamp}-${idxCounter.val++}--`

    // 1. コンテナ（子要素を持つノード）
    if (n.children.size > 0) {
      const idBody = `${groupPrefix}body`
      const idHeader = `${groupPrefix}header`
      const idTitle = `${groupPrefix}title`
      box.primaryShapeId = idBody

      const fill = n.fill || '#F8FAFC'
      const stroke = n.stroke || (n.strokeDash ? '#64748B' : '#3B82F6')
      const font = pickFont(n.label, 'Noto Sans JP', 700)

      if (n.strokeDash) {
        containerFragments.push(
          `<rect id="${idBody}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="12" fill="${fill}" fill-opacity="0.7" stroke="${stroke}" stroke-opacity="1" stroke-width="1.8" stroke-dasharray="${n.strokeDash} 4"/>`,
          `<text id="${idTitle}" x="${box.x + 16}" y="${box.y + 26}" font-family="${font}" font-size="13" font-weight="700" font-style="normal" text-anchor="start" fill="#334155" fill-opacity="1">${escXml(n.label)}</text>`,
        )
      } else {
        const headerH = 34
        containerFragments.push(
          `<rect id="${idBody}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="10" fill="${fill}" fill-opacity="1" stroke="${stroke}" stroke-opacity="1" stroke-width="1.8"/>`,
          `<path id="${idHeader}" d="M ${box.x + 10} ${box.y} H ${box.x + box.width - 10} A 10 10 0 0 1 ${box.x + box.width} ${box.y + 10} V ${box.y + headerH} H ${box.x} V ${box.y + 10} A 10 10 0 0 1 ${box.x + 10} ${box.y} Z" fill="#DBEAFE" fill-opacity="1" stroke="${stroke}" stroke-opacity="1" stroke-width="1.8"/>`,
          `<text id="${idTitle}" x="${box.x + 14}" y="${box.y + 22}" font-family="${font}" font-size="13" font-weight="700" font-style="normal" text-anchor="start" fill="#1E3A8A" fill-opacity="1">${escXml(n.label)}</text>`,
        )
      }
      continue
    }

    // 2. 構成図アイコン（icon 指定または cloud / person / queue 形状）
    const iconAliasMap: Record<string, DiagramIconKind> = {
      cloud: 'cloud',
      person: 'user',
      user: 'user',
      queue: 'queue',
    }
    const resolvedIconKind = (n.icon || iconAliasMap[n.shape || '']) as DiagramIconKind | undefined
    const iconSpec = resolvedIconKind
      ? DIAGRAM_ICONS.find(item => item.kind === resolvedIconKind)
      : undefined

    if (iconSpec) {
      const customSpec = {
        ...iconSpec,
        label: n.label,
        ...(n.fill ? { bg: n.fill } : {}),
        ...(n.stroke ? { border: n.stroke, accent: n.stroke } : {}),
      }
      const built = buildDiagramIconNodeSvg({
        spec: customSpec,
        groupPrefix,
        cx,
        cy,
        pickFont,
      })
      box.primaryShapeId = built.ids[0] // --card をコネクター接続先にする
      nodeFragments.push(built.svg)
      continue
    }

    // 3. 一般図形（rectangle / circle / oval / diamond / hexagon / cylinder）
    const shapeId = `${groupPrefix}shape`
    const labelId = `${groupPrefix}label`
    box.primaryShapeId = shapeId
    const font = pickFont(n.label, 'Noto Sans JP', 700)

    const fill = n.fill || '#EFF6FF'
    const stroke = n.stroke || '#2563EB'
    let shapeEl = ''

    switch (n.shape) {
      case 'circle': {
        const r = Math.min(box.width, box.height) / 2
        shapeEl = `<circle id="${shapeId}" cx="${cx}" cy="${cy}" r="${r}" fill="${n.fill || '#FFF7ED'}" fill-opacity="1" stroke="${n.stroke || '#EA580C'}" stroke-opacity="1" stroke-width="1.8"/>`
        break
      }
      case 'oval': {
        shapeEl = `<ellipse id="${shapeId}" cx="${cx}" cy="${cy}" rx="${box.width / 2}" ry="${box.height / 2}" fill="${n.fill || '#FDF2F8'}" fill-opacity="1" stroke="${n.stroke || '#DB2777'}" stroke-opacity="1" stroke-width="1.8"/>`
        break
      }
      case 'diamond': {
        shapeEl = `<polygon id="${shapeId}" points="${cx},${box.y} ${box.x + box.width},${cy} ${cx},${box.y + box.height} ${box.x},${cy}" fill="${n.fill || '#FEFCE8'}" fill-opacity="1" stroke="${n.stroke || '#CA8A04'}" stroke-opacity="1" stroke-width="1.8"/>`
        break
      }
      case 'hexagon': {
        const inset = 22
        shapeEl = `<polygon id="${shapeId}" points="${box.x + inset},${box.y} ${box.x + box.width - inset},${box.y} ${box.x + box.width},${cy} ${box.x + box.width - inset},${box.y + box.height} ${box.x + inset},${box.y + box.height} ${box.x},${cy}" fill="${n.fill || '#F5F3FF'}" fill-opacity="1" stroke="${n.stroke || '#7C3AED'}" stroke-opacity="1" stroke-width="1.8" stroke-linejoin="round"/>`
        break
      }
      case 'cylinder': {
        const rx = box.width / 2
        const ry = 12
        shapeEl = `<path id="${shapeId}" d="M ${box.x} ${box.y + ry} A ${rx} ${ry} 0 0 1 ${box.x + box.width} ${box.y + ry} V ${box.y + box.height - ry} A ${rx} ${ry} 0 0 1 ${box.x} ${box.y + box.height - ry} Z M ${box.x} ${box.y + ry} A ${rx} ${ry} 0 0 0 ${box.x + box.width} ${box.y + ry}" fill="${n.fill || '#ECFEFF'}" fill-opacity="1" stroke="${n.stroke || '#0891B2'}" stroke-opacity="1" stroke-width="1.8" stroke-linejoin="round"/>`
        break
      }
      default: {
        const rx = n.shape === 'rectangle' ? 4 : 12
        shapeEl = `<rect id="${shapeId}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="${rx}" fill="${fill}" fill-opacity="1" stroke="${stroke}" stroke-opacity="1" stroke-width="1.8"/>`
        break
      }
    }

    nodeFragments.push(
      shapeEl,
      `<text id="${labelId}" x="${cx}" y="${cy + 5}" font-family="${font}" font-size="13" font-weight="700" font-style="normal" text-anchor="middle" fill="#1E293B" fill-opacity="1">${escXml(n.label)}</text>`,
    )
  }
  // 4. エッジを本エディタのネイティブコネクター（ConnectorRecord）として接続生成（同一辺マルチポート自動分散付き）
  const connectors: Record<string, ConnectorRecord> = {}
  const edgeFragments: string[] = []
  const nodePortCounts: Record<string, number> = {}

  const getPortCoords = (
    b: LayoutBox,
    side: PortSide,
    t = 0.5,
  ): { x: number; y: number } => {
    const ratio = Math.max(0.08, Math.min(0.92, t))
    switch (side) {
      case 'top':
        return { x: b.x + b.width * ratio, y: b.y }
      case 'right':
        return { x: b.x + b.width, y: b.y + b.height * ratio }
      case 'bottom':
        return { x: b.x + b.width * ratio, y: b.y + b.height }
      case 'left':
        return { x: b.x, y: b.y + b.height * ratio }
    }
  }
/*
  const allNodeBoxes = [...layoutBoxes.values()].flatMap(b => {
    if (b.node.children.size === 0) {
      return [{ x: b.x, y: b.y, width: b.width, height: b.height }]
    }
    // ヘッダ帯付きコンテナの場合、上部タイトルバー領域（高さ36px）を障害物として登録
    if (!b.node.strokeDash) {
      return [{ x: b.x, y: b.y, width: b.width, height: 36 }]
    }
    return []
  })
*/

  const allNodeBoxes = [...layoutBoxes.values()].flatMap(b => {
    const boxes: { x: number; y: number; width: number; height: number }[] = [
      { x: b.x, y: b.y, width: b.width, height: b.height },
    ]
    // ヘッダ帯付きコンテナの場合、上部タイトルバー領域（高さ36px）も独立した障害物として登録
    if (b.node.children.size > 0 && !b.node.strokeDash) {
      boxes.push({ x: b.x, y: b.y, width: b.width, height: 36 })
    }
    return boxes
  })


  // パス1: 各エッジの接続辺（startPort / endPort）を決定してグループ化
  interface DraftEdge {
    index: number
    edge: D2EdgeAst
    srcBox: LayoutBox
    dstBox: LayoutBox
    startPort: PortSide
    endPort: PortSide
    startT: number
    endT: number
  }

  const draftEdges: DraftEdge[] = []
  parsed.edges.forEach((edge, i) => {
    const srcBox = layoutBoxes.get(edge.from)
    const dstBox = layoutBoxes.get(edge.to)
    if (!srcBox || !dstBox) return

    const dx = dstBox.x + dstBox.width / 2 - (srcBox.x + srcBox.width / 2)
    const dy = dstBox.y + dstBox.height / 2 - (srcBox.y + srcBox.height / 2)

    let startPort: PortSide
    let endPort: PortSide
    if (Math.abs(dx) >= Math.abs(dy)) {
      startPort = dx >= 0 ? 'right' : 'left'
      endPort = dx >= 0 ? 'left' : 'right'
    } else {
      startPort = dy >= 0 ? 'bottom' : 'top'
      endPort = dy >= 0 ? 'top' : 'bottom'
    }

    draftEdges.push({
      index: i,
      edge,
      srcBox,
      dstBox,
      startPort,
      endPort,
      startT: 0.5,
      endT: 0.5,
    })
  })

  // パス2: 同一図形・同一辺に接続される複数コネクターを相手図形の座標順にソートして均等分散
  const sideBuckets = new Map<
    string,
    { draft: DraftEdge; isStart: boolean; otherCenter: number; shapeId: string }[]
  >()
/*
  for (const d of draftEdges) {
    const sKey = `${d.srcBox.primaryShapeId}:${d.startPort}`
    const sOther =
      d.startPort === 'left' || d.startPort === 'right'
        ? d.dstBox.y + d.dstBox.height / 2
        : d.dstBox.x + d.dstBox.width / 2
    if (!sideBuckets.has(sKey)) sideBuckets.set(sKey, [])
    sideBuckets.get(sKey)!.push({
      draft: d,
      isStart: true,
      otherCenter: sOther,
      shapeId: d.srcBox.primaryShapeId,
    })

    const eKey = `${d.dstBox.primaryShapeId}:${d.endPort}`
    const eOther =
      d.endPort === 'left' || d.endPort === 'right'
        ? d.srcBox.y + d.srcBox.height / 2
        : d.srcBox.x + d.srcBox.width / 2
    if (!sideBuckets.has(eKey)) sideBuckets.set(eKey, [])
    sideBuckets.get(eKey)!.push({
      draft: d,
      isStart: false,
      otherCenter: eOther,
      shapeId: d.dstBox.primaryShapeId,
    })
  }
*/
  for (const d of draftEdges) {
    const sKey = `${d.srcBox.primaryShapeId}:${d.startPort}`
    const sOther =
      d.startPort === 'left' || d.startPort === 'right'
        ? d.dstBox.y + d.dstBox.height / 2
        : d.dstBox.x + d.dstBox.width / 2
    if (!sideBuckets.has(sKey)) sideBuckets.set(sKey, [])
    sideBuckets.get(sKey)!.push({
      draft: d,
      isStart: true,
      otherCenter: sOther,
      shapeId: d.srcBox.primaryShapeId,
    })

    const eKey = `${d.dstBox.primaryShapeId}:${d.endPort}`
    const eOther =
      d.endPort === 'left' || d.endPort === 'right'
        ? d.srcBox.y + d.srcBox.height / 2
        : d.srcBox.x + d.srcBox.width / 2
    if (!sideBuckets.has(eKey)) sideBuckets.set(eKey, [])
    sideBuckets.get(eKey)!.push({
      draft: d,
      isStart: false,
      otherCenter: eOther,
      shapeId: d.dstBox.primaryShapeId,
    })
  }

  for (const entries of sideBuckets.values()) {
    const count = entries.length
    if (count <= 1) continue

    // 相手図形が上（または左）にあるものから順に並べることで線の交差を防止
    entries.sort((a, b) => a.otherCenter - b.otherCenter)
    entries.forEach((item, idx) => {
      const t = Number(((idx + 1) / (count + 1)).toFixed(4))
      if (item.isStart) {
        item.draft.startT = t
      } else {
        item.draft.endT = t
      }
      nodePortCounts[item.shapeId] = Math.max(nodePortCounts[item.shapeId] ?? 1, count)
    })
  }

  // パス3: 分散されたポート座標でルーティングとSVGパス・ラベルを生成
  for (const d of draftEdges) {
    const { index: i, edge, srcBox, dstBox, startPort, endPort, startT, endT } = d
    const sPos = getPortCoords(srcBox, startPort, startT)
    const ePos = getPortCoords(dstBox, endPort, endT)

    const startEp: ConnectorEndpoint = {
      nodeId: srcBox.primaryShapeId,
      port: startPort,
      t: startT,
      x: sPos.x,
      y: sPos.y,
    }
    const endEp: ConnectorEndpoint = {
      nodeId: dstBox.primaryShapeId,
      port: endPort,
      t: endT,
      x: ePos.x,
      y: ePos.y,
    }

    const style: ConnectorStyle = edge.curved
      ? 'curved'
      : edge.straight
        ? 'straight'
        : 'elbow'

    const startArrow: ArrowHeadStyle =
      edge.arrow === '<-' || edge.arrow === '<->' ? 'arrow' : 'none'
    const endArrow: ArrowHeadStyle =
      edge.arrow === '->' || edge.arrow === '<->' ? 'arrow' : 'none'

    const pts = computeConnectorPoints(startEp, endEp, style, srcBox, dstBox, allNodeBoxes)
    const cmds = buildConnectorCommands(pts, 11, {
      style,
      start: startEp,
      end: endEp,
      startArrow,
      endArrow,
    })

    const connId = `conn-${stamp}-${i + 1}`
    const dStr = cmds.map(c => c.join(' ')).join(' ')
    edgeFragments.push(
      `<path id="${connId}" d="${dStr}" fill="none" stroke="#2563EB" stroke-opacity="1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    )

    let labelId: string | undefined
    if (edge.label) {
      labelId = `conn-label-${stamp}-${i + 1}`
      const mid = getRouteMidPlacement(pts)
      const midX = mid.x
      const midY = Number((mid.y - 8).toFixed(2))
      const font = pickFont(edge.label, 'Noto Sans JP', 700)
      edgeFragments.push(
        `<text id="${labelId}" x="${midX}" y="${midY}" font-family="${font}" font-size="12" font-weight="700" font-style="normal" text-anchor="middle" xml:space="preserve" fill="#1E293B" fill-opacity="1">${escXml(edge.label)}</text>`,
      )
    }

    connectors[connId] = {
      id: connId,
      style,
      start: startEp,
      end: endEp,
      startArrow,
      endArrow,
      ...(labelId ? { labelId } : {}),
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">`,
    ...containerFragments,
    ...nodeFragments,
    ...edgeFragments,
    `</svg>`,
  ].join('\n')

  return { svg, connectors, nodePortCounts }
}
