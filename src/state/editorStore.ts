import { createSignal, createMemo, createEffect } from 'solid-js'

import JSZip from 'jszip'
import { create } from 'fontkit'
import {
  createEditorDocument,
  validateEditorDocument,
  applyEditorEdits,
  undoEditorEdit,
  redoEditorEdit,
  replaceEditorDocument,
  exportEditorDocument,
} from '../core/index.js'

import { inlineSvgStyles } from '../core/inlineSvgStyles'


import {
  type ConnectorRecord,
  type ConnectorStyle,
  type ConnectorEndpoint,
  type ArrowHeadStyle,
  type LineSegment,
  resolvePortPosition,
  computeConnectorPoints,
  resolveConnectorRoutePoints,
  buildConnectorCommands,
  computePathBox,
  extractSegments,
  getRouteMidpoint,
  resolveConnectorLabelMidpoint,
  resolveConnectorLabelPlacement,
} from '../core/connectorRouting'


import { CONTAINER_PRESETS, type ContainerPresetKind } from '../core/containerPresets'

import {
  DIAGRAM_ICONS,
  buildDiagramIconNodeSvg,
  type DiagramIconKind,
} from '../core/diagramIcons'

import { convertD2ToEditorData } from '../core/d2Parser'


//import abelRegularUrl from '../../examples/fonts/Abel-Regular.ttf?url'
//import notoSansJpUrl from '../../examples/fonts/NotoSansJP-Regular.ttf?url'
//import notoSansJpBoldUrl from '../../examples/fonts/NotoSansJP-Bold.ttf?url'

import abelRegularUrl from '../../fonts/Abel-Regular.ttf?url'
import notoSansJpUrl from '../../fonts/NotoSansJP-Regular.ttf?url'
import notoSansJpBoldUrl from '../../fonts/NotoSansJP-Bold.ttf?url'


export interface LoadedFontSpec {
  family: string
  bytes: Uint8Array
  weight: 400 | 700
  style: 'normal' | 'italic'
}

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
</svg>`

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <!-- ヘッダーアクセント＆タイトル -->
  <rect id="header-pill" x="64" y="48" width="136" height="26" rx="13" fill="#DBEAFE"/>
  <text id="header-badge-text" x="132" y="65" font-family="Noto Sans JP" font-size="11" font-weight="700" text-anchor="middle" fill="#1D4ED8">SVG TO PPTX STUDIO</text>
  <text id="slide-title" x="64" y="114" font-family="Noto Sans JP" font-size="28" font-weight="700" text-anchor="start" fill="#0F172A">ブラウザ完結の図解・スライド編集</text>
  <text id="slide-subtitle" x="64" y="144" font-family="Noto Sans JP" font-size="14" font-weight="400" text-anchor="start" fill="#64748B">SVG図形とテキストをそのままPowerPointの編集可能なネイティブ要素へ変換します</text>

  <!-- ステップ 1 カード -->
  <rect id="card-1" x="64" y="186" width="252" height="270" rx="14" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
  <rect id="card-1-top" x="64" y="186" width="252" height="6" rx="3" fill="#2563EB"/>
  <circle id="step-1-circle" cx="106" cy="234" r="20" fill="#DBEAFE"/>
  <text id="step-1-num" x="106" y="240" font-family="Noto Sans JP" font-size="15" font-weight="700" text-anchor="middle" fill="#1D4ED8">01</text>
  <text id="step-1-title" x="86" y="286" font-family="Noto Sans JP" font-size="17" font-weight="700" text-anchor="start" fill="#1E293B">SVGを読み込む</text>
  <text id="step-1-desc-1" x="86" y="316" font-family="Noto Sans JP" font-size="12" font-weight="400" text-anchor="start" fill="#475569">D2・Figma・Draw.io等の</text>
  <text id="step-1-desc-2" x="86" y="336" font-family="Noto Sans JP" font-size="12" font-weight="400" text-anchor="start" fill="#475569">SVGファイルをドラッグ＆ドロップ</text>
  <rect id="step-1-tag" x="86" y="404" width="96" height="26" rx="6" fill="#EFF6FF" stroke="#BFDBFE" stroke-width="1"/>
  <text id="step-1-tag-text" x="134" y="421" font-family="Noto Sans JP" font-size="11" font-weight="700" text-anchor="middle" fill="#2563EB">自動スタイル展開</text>

  <!-- 矢印 1 -> 2 -->
  <line id="arrow-1-2" x1="326" y1="321" x2="346" y2="321" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
  <polygon id="arrow-1-2-head" points="344,315 353,321 344,327" fill="#94A3B8"/>

  <!-- ステップ 2 カード -->
  <rect id="card-2" x="354" y="186" width="252" height="270" rx="14" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
  <rect id="card-2-top" x="354" y="186" width="252" height="6" rx="3" fill="#0D9488"/>
  <circle id="step-2-circle" cx="396" cy="234" r="20" fill="#CCFBF1"/>
  <text id="step-2-num" x="396" y="240" font-family="Noto Sans JP" font-size="15" font-weight="700" text-anchor="middle" fill="#0F766E">02</text>
  <text id="step-2-title" x="376" y="286" font-family="Noto Sans JP" font-size="17" font-weight="700" text-anchor="start" fill="#1E293B">キャンバスで微調整</text>
  <text id="step-2-desc-1" x="376" y="316" font-family="Noto Sans JP" font-size="12" font-weight="400" text-anchor="start" fill="#475569">要素の移動・リサイズや</text>
  <text id="step-2-desc-2" x="376" y="336" font-family="Noto Sans JP" font-size="12" font-weight="400" text-anchor="start" fill="#475569">文言・配色の変更を即時反映</text>
  <rect id="step-2-tag" x="376" y="404" width="96" height="26" rx="6" fill="#F0FDFA" stroke="#99F6E4" stroke-width="1"/>
  <text id="step-2-tag-text" x="424" y="421" font-family="Noto Sans JP" font-size="11" font-weight="700" text-anchor="middle" fill="#0D9488">Undo / Redo対応</text>

  <!-- 矢印 2 -> 3 -->
  <line id="arrow-2-3" x1="616" y1="321" x2="636" y2="321" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
  <polygon id="arrow-2-3-head" points="634,315 643,321 634,327" fill="#94A3B8"/>

  <!-- ステップ 3 カード -->
  <rect id="card-3" x="644" y="186" width="252" height="270" rx="14" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
  <rect id="card-3-top" x="644" y="186" width="252" height="6" rx="3" fill="#EA580C"/>
  <circle id="step-3-circle" cx="686" cy="234" r="20" fill="#FFEDD5"/>
  <text id="step-3-num" x="686" y="240" font-family="Noto Sans JP" font-size="15" font-weight="700" text-anchor="middle" fill="#C2410C">03</text>
  <text id="step-3-title" x="666" y="286" font-family="Noto Sans JP" font-size="17" font-weight="700" text-anchor="start" fill="#1E293B">PPTXへ書き出し</text>
  <text id="step-3-desc-1" x="666" y="316" font-family="Noto Sans JP" font-size="12" font-weight="400" text-anchor="start" fill="#475569">画像化せずベクター図形と</text>
  <text id="step-3-desc-2" x="666" y="336" font-family="Noto Sans JP" font-size="12" font-weight="400" text-anchor="start" fill="#475569">テキストボックスのまま出力</text>
  <rect id="step-3-tag" x="666" y="404" width="108" height="26" rx="6" fill="#FFF7ED" stroke="#FED7AA" stroke-width="1"/>
  <text id="step-3-tag-text" x="720" y="421" font-family="Noto Sans JP" font-size="11" font-weight="700" text-anchor="middle" fill="#EA580C">PowerPoint互換</text>

  <!-- フッターノート -->
  <text id="footer-note" x="64" y="498" font-family="Noto Sans JP" font-size="11" font-weight="400" text-anchor="start" fill="#94A3B8">任意のテキストや図形をクリックして編集をお試しください</text>
</svg>`

const BUILTIN_D2_SAMPLE = `direction: right

client: Web Browser {
  icon: browser
}

waf: Edge Security {
  icon: firewall
}

aws: AWS Production VPC {
  alb: Load Balancer {
    icon: load-balancer
  }

  subnet: Application Subnet {
    style.stroke-dash: 4
    api: API Gateway {
      icon: api-gateway
    }
    worker: Auth Service {
      icon: microservice
    }
    ai: LLM Engine {
      icon: ai-llm
    }
  }

  db: User DB {
    shape: cylinder
  }

  alb -> subnet.api: HTTPS
  subnet.api -> subnet.worker: gRPC
  subnet.api -> subnet.ai: Prompt {
    style.curved: true
  }
  subnet.worker -> db: SQL Query
}

client -> waf: Request
waf -> aws.alb: Filtered`


const STORAGE_KEY = 'svg-pptx-editor-session-v1'
const THEME_STORAGE_KEY = 'svg-pptx-editor-theme-v1'
const CONNECTOR_STORAGE_KEY = 'svg-pptx-editor-connectors-v1'
const LINE_JUMP_STORAGE_KEY = 'svg-pptx-editor-line-jump-v1'
const PORT_COUNTS_STORAGE_KEY = 'svg-pptx-editor-port-counts-v1'

export type AddShapeKind =
  | 'text'
  | 'rect'
  | 'round-rect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'parallelogram'
  | 'hexagon'
  | 'cylinder'
  | 'star'
  | 'callout'
  | 'brace'
  | 'line'
  | 'arrow'
  | 'double-arrow'
  | 'dashed-arrow'
  | 'elbow-arrow'

export function createEditorStore() {
  const [doc, setDoc] = createSignal<any>(null)
  const [svgPreview, setSvgPreview] = createSignal<string>('')
  const [docName, setDocName] = createSignal<string>('Untitled.svg')
  const [fonts, setFonts] = createSignal<LoadedFontSpec[]>([])
  const [selectedIds, setSelectedIds] = createSignal<Set<string>>(new Set())
  const [busy, setBusy] = createSignal<boolean>(false)
  const [notice, setNotice] = createSignal<{
    message: string
    error: boolean
  } | null>(null)
  const [zoom, setZoom] = createSignal<string>('fit')
  const [activeExample, setActiveExample] = createSignal<string | null>(null)

  const getInitialTheme = (): 'light' | 'dark' => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }

  const [theme, setTheme] = createSignal<'light' | 'dark'>(getInitialTheme())
  const [clipboard, setClipboard] = createSignal<any[]>([])

  const [connectors, setConnectors] = createSignal<Record<string, ConnectorRecord>>({})
  const [connectorMode, setConnectorMode] = createSignal<ConnectorStyle | null>(null)
  const [lineJump, setLineJump] = createSignal<boolean>(
    localStorage.getItem(LINE_JUMP_STORAGE_KEY) !== 'false',
  )

  const [nodePortCounts, setNodePortCounts] = createSignal<Record<string, number>>({})

const [d2EditorOpen, setD2EditorOpen] = createSignal<boolean>(false)
const [d2Code, setD2Code] = createSignal<string>(BUILTIN_D2_SAMPLE)


  // 指定図形（複数可）の1辺あたり接続ポイント数を変更（1〜8）
  const setNodePortCount = (ids: string[], count: number) => {
    const clamped = Math.max(1, Math.min(8, Math.floor(count || 1)))
    setNodePortCounts(prev => {
      const next = { ...prev }
      for (const id of ids) {
        if (clamped === 1) {
          delete next[id] // デフォルト(1)はストレージ節約のため削除
        } else {
          next[id] = clamped
        }
      }
      try {
        localStorage.setItem(PORT_COUNTS_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  // 選択中オブジェクトをクリップボードへコピー
  const copySelected = () => {
    const targets = selectedNodes()
    if (!targets.length) return
    setClipboard(JSON.parse(JSON.stringify(targets)))
    notify(`${targets.length}個のオブジェクトをコピーしました`)
  }

  // クリップボード（または直接指定されたノード配列）から貼り付け
  const pasteObjects = async (offset = 24, sourceItems?: any[]) => {
    const current = doc()
    const items = sourceItems ?? clipboard()
    if (!current || !items.length || busy()) return

    setBusy(true)
    try {
      const newIds: string[] = []
      const shadowUpdates: any[] = []

      const svgFragments = items.map((node: any, idx: number) => {
        const uid = `copy-${Date.now().toString(36)}-${idx}`
        newIds.push(uid)

        const fill = node.fill
          ? `fill="#${node.fill.color}" fill-opacity="${node.fill.opacity}"`
          : 'fill="none"'

        if (node.kind === 'path') {
          const shiftedCommands = node.commands
            .map((cmd: any[]) =>
              cmd.map((val, i) => (i === 0 ? val : Number(val) + offset)).join(' '),
            )
            .join(' ')

          const s = node.stroke
          const stroke = s
            ? ` stroke="#${s.color}" stroke-opacity="${s.opacity}" stroke-width="${s.width}" stroke-linecap="${s.linecap}" stroke-linejoin="${s.linejoin}" stroke-miterlimit="${s.miterlimit}"${s.dash ? ` stroke-dasharray="${s.dash.join(' ')}"` : ''}`
            : ''

          if (node.shadow) {
            shadowUpdates.push({
              type: 'update',
              id: uid,
              changes: { shadow: { ...node.shadow } },
            })
          }

          return `<path id="${uid}" d="${shiftedCommands}" ${fill}${stroke}/>`
        } else {
          const escapedText = String(node.text)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')

          return `<text id="${uid}" x="${node.x + offset}" y="${node.y + offset}" font-family="${node.fontFamily}" font-size="${node.fontSize}" font-weight="${node.fontWeight}" font-style="${node.fontStyle}" text-anchor="${node.anchor}" xml:space="preserve" ${fill}>${escapedText}</text>`
        }
      })

      const updatedSvg = current.sourceSvg.replace(
        /<\/svg>\s*$/i,
        `${svgFragments.join('\n')}\n</svg>\n`,
      )

      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )

      if (shadowUpdates.length > 0) {
        next = await applyEditorEdits(
          next,
          {
            baseRevision: next.revision,
            actor: 'human',
            operations: shadowUpdates,
          },
          conversionOptions(),
        )
      }

      await syncExportAndSave(next)
      setSelectedIds(new Set(newIds))

      // 連続貼り付け用に、ずらした座標の配列をクリップボードへ保存
      setClipboard(
        items.map((node: any) =>
          node.kind === 'path'
            ? {
                ...node,
                commands: node.commands.map((cmd: any[]) =>
                  cmd.map((v, i) => (i === 0 ? v : Number(v) + offset)),
                ),
              }
            : { ...node, x: node.x + offset, y: node.y + offset },
        ),
      )
      notify(`${newIds.length}個のオブジェクトを複製・貼り付けしました`)
    } catch (e: any) {
      notify(e.message || '貼り付けに失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  // 選択中オブジェクトをその場で複製（ボタンや Ctrl+D 用）
  const duplicateSelected = async () => {
    const targets = selectedNodes()
    if (!targets.length || busy()) return
    await pasteObjects(24, JSON.parse(JSON.stringify(targets)))
  }

  // Solid 2.0 の createEffect(compute, effect) で DOM 属性と localStorage を同期
  createEffect(
    () => theme(),
    current => {
      document.documentElement.dataset.theme = current
      try {
        localStorage.setItem(THEME_STORAGE_KEY, current)
      } catch {
        // ignore
      }
    },
  )

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))
  }

  const preloadBundledFonts = async () => {
    const urls = [notoSansJpUrl, notoSansJpBoldUrl, abelRegularUrl]
    const loaded: LoadedFontSpec[] = []

    for (const url of urls) {
      try {
        const res = await fetch(url)
        if (!res.ok) continue
        const bytes = new Uint8Array(await res.arrayBuffer())
        const parsed = create(Buffer.from(bytes))
        const weight = parsed['OS/2']?.usWeightClass === 700 ? 700 : 400
        const isItalic = Boolean(
          parsed.italicAngle ||
          parsed.head?.macStyle?.italic ||
          parsed['OS/2']?.fsSelection?.italic,
        )
        loaded.push({
          family: parsed.familyName,
          bytes,
          weight,
          style: isItalic ? 'italic' : 'normal',
        })
      } catch {
        // 読み込み失敗時はスキップ
      }
    }

    if (loaded.length) {
      setFonts(prev => [...prev, ...loaded])
    }
  }

  let noticeTimer: number | undefined

  const notify = (message: string, error = false) => {
    window.clearTimeout(noticeTimer)
    setNotice({ message, error })
    if (!error) {
      noticeTimer = window.setTimeout(() => setNotice(null), 4500)
    }
  }

  const conversionOptions = createMemo(() => ({
    fonts: fonts(),
    title: docName().replace(/\.[^.]+$/, ''),
  }))

  const nodes = createMemo(() => doc()?.scene?.nodes ?? [])
  const selectedNodes = createMemo(() => nodes().filter((n: any) => selectedIds().has(n.id)))
  const canUndo = createMemo(() => Boolean(doc()?.history?.past?.length))
  const canRedo = createMemo(() => Boolean(doc()?.history?.future?.length))

  const syncExportAndSave = async (nextDoc: any, nextName = docName()) => {
    const validIds = new Set<string>(nextDoc.scene.nodes.map((n: any) => n.id))
    setSelectedIds(prev => new Set([...prev].filter(id => validIds.has(id))))

    // 削除されたコネクターや接続先が消えたコネクター情報を整理
    setConnectors(prev => {
      const next: Record<string, ConnectorRecord> = {}
      for (const [cid, rec] of Object.entries(prev)) {
        if (!validIds.has(cid)) continue
        next[cid] = {
          ...rec,
          start:
            rec.start.nodeId && !validIds.has(rec.start.nodeId)
              ? { ...rec.start, nodeId: null }
              : rec.start,
          end:
            rec.end.nodeId && !validIds.has(rec.end.nodeId)
              ? { ...rec.end, nodeId: null }
              : rec.end,
        }
      }
      return next
    })

    setDoc(nextDoc)
    setDocName(nextName)
    setSvgPreview(nextDoc.sourceSvg)

    window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: nextName, document: nextDoc }))
        localStorage.setItem(CONNECTOR_STORAGE_KEY, JSON.stringify(connectors()))
      } catch {
        // ignore
      }
    }, 0)
  }

  // 白抜きピルOFF時：線の角度に応じて線と重ならない外側座標（横線なら上、縦線なら右側）を算出
  const computeFloatingLabelPos = (
    mid: { x: number; y: number; angle: number },
    textWidth: number,
  ): { x: number; y: number } => {
    // 進行方向ベクトル (ux, uy) に対する法線ベクトル (nx, ny)
    const ux = Math.cos(mid.angle)
    const uy = Math.sin(mid.angle)
    // 常に「上側または右側」へ逃がす法線を選択
    let nx = uy
    let ny = -ux
    if (ny > 0.2 || (Math.abs(ny) <= 0.2 && nx < 0)) {
      nx = -nx
      ny = -ny
    }

    // テキストの半幅・半高に応じて線から十分離す
    const halfW = Math.max(16, textWidth / 2)
    const halfH = 8
    const dist = Math.abs(nx) * (halfW + 8) + Math.abs(ny) * (halfH + 6)

    return {
      x: Number((mid.x + nx * dist).toFixed(2)),
      y: Number((mid.y + ny * dist + 4).toFixed(2)),
    }
  }

  // コネクターラベル背面の白抜きピル（角丸矩形）のベクターコマンドを生成
  const buildLabelPillCommands = (cx: number, cy: number, textWidth: number) => {
    const padX = 10
    const w = Math.max(32, textWidth + padX * 2)
    const h = 22
    const rx = 6
    const x = cx - w / 2
    const y = cy - h / 2

    return [
      ['M', Number((x + rx).toFixed(2)), Number(y.toFixed(2))],
      ['L', Number((x + w - rx).toFixed(2)), Number(y.toFixed(2))],
      [
        'C',
        Number((x + w - rx * 0.45).toFixed(2)),
        Number(y.toFixed(2)),
        Number((x + w).toFixed(2)),
        Number((y + rx * 0.45).toFixed(2)),
        Number((x + w).toFixed(2)),
        Number((y + rx).toFixed(2)),
      ],
      ['L', Number((x + w).toFixed(2)), Number((y + h - rx).toFixed(2))],
      [
        'C',
        Number((x + w).toFixed(2)),
        Number((y + h - rx * 0.45).toFixed(2)),
        Number((x + w - rx * 0.45).toFixed(2)),
        Number((y + h).toFixed(2)),
        Number((x + w - rx).toFixed(2)),
        Number((y + h).toFixed(2)),
      ],
      ['L', Number((x + rx).toFixed(2)), Number((y + h).toFixed(2))],
      [
        'C',
        Number((x + rx * 0.45).toFixed(2)),
        Number((y + h).toFixed(2)),
        Number(x.toFixed(2)),
        Number((y + h - rx * 0.45).toFixed(2)),
        Number(x.toFixed(2)),
        Number((y + h - rx).toFixed(2)),
      ],
      ['L', Number(x.toFixed(2)), Number((y + rx).toFixed(2))],
      [
        'C',
        Number(x.toFixed(2)),
        Number((y + rx * 0.45).toFixed(2)),
        Number((x + rx * 0.45).toFixed(2)),
        Number(y.toFixed(2)),
        Number((x + rx).toFixed(2)),
        Number(y.toFixed(2)),
      ],
      ['Z'],
    ]
  }

  // 全コネクターの最新ルート・始点終点マーカー・交差飛び越し・ラベル位置を再計算
  const buildAllConnectorOps = (
    sceneNodes: any[],
    connMap: Record<string, ConnectorRecord>,
    useLineJump = lineJump(),
  ) => {
    const nodeMap = new Map<string, any>(sceneNodes.map((n: any) => [n.id, n]))
    const updatedConns: Record<string, ConnectorRecord> = { ...connMap }
    const routedList: {
      id: string
      rec: ConnectorRecord
      points: [number, number][]
      segments: LineSegment[]
    }[] = []

    for (const rec of Object.values(connMap)) {
      const connNode = nodeMap.get(rec.id)
      if (!connNode || connNode.kind !== 'path') continue

      let nextStart = { ...rec.start }
      let nextEnd = { ...rec.end }

      if (rec.start.nodeId) {
        const target = nodeMap.get(rec.start.nodeId)
        if (target && target.kind === 'path') {
          const p = resolvePortPosition(
            computePathBox(target.commands),
            rec.start.port,
            rec.start.t ?? 0.5,
          )
          nextStart = { ...nextStart, x: p.x, y: p.y }
        }
      }
      if (rec.end.nodeId) {
        const target = nodeMap.get(rec.end.nodeId)
        if (target && target.kind === 'path') {
          const p = resolvePortPosition(
            computePathBox(target.commands),
            rec.end.port,
            rec.end.t ?? 0.5,
          )
          nextEnd = { ...nextEnd, x: p.x, y: p.y }
        }
      }



      const nextRec: ConnectorRecord = {
        ...rec,
        start: nextStart,
        end: nextEnd,
      }
      updatedConns[rec.id] = nextRec

      const startBox =
        nextStart.nodeId && nodeMap.get(nextStart.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(nextStart.nodeId).commands)
          : null
      const endBox =
        nextEnd.nodeId && nodeMap.get(nextEnd.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(nextEnd.nodeId).commands)
          : null
/*
      // シーン内の全図形（コネクターおよび親コンテナ外枠を除く、ただしヘッダ帯は障害物に含める）
      const connIdSet = new Set<string>(Object.keys(connMap))
      const allShapeBoxes = sceneNodes
        .filter(
          (n: any) =>
            n.kind === 'path' &&
            !connIdSet.has(n.id) &&
            !/--(body|zone|box|badge|bg)$/.test(n.id),
        )
        .map((n: any) => computePathBox(n.commands))
*/
      // シーン内の全図形・コンテナ枠を障害物リストとして収集（端点が内側にあるコンテナはrouting側で自動除外）
      const connIdSet = new Set<string>(Object.keys(connMap))
      const allShapeBoxes = sceneNodes
        .filter(
          (n: any) =>
            n.kind === 'path' &&
            !connIdSet.has(n.id) &&
            !/--(badge|bg)$/.test(n.id),
        )
        .map((n: any) => computePathBox(n.commands))


      const pts = resolveConnectorRoutePoints(nextRec, startBox, endBox, allShapeBoxes)

      routedList.push({
        id: rec.id,
        rec: nextRec,
        points: pts,
        segments: extractSegments(pts),
      })
    }

    const ops: any[] = []
    for (const item of routedList) {
      const otherSegments = routedList
        .filter(other => other.id !== item.id && other.rec.style === 'elbow')
        .flatMap(other => other.segments)

      const cmds = buildConnectorCommands(item.points, 11, {
        lineJump: useLineJump && item.rec.style === 'elbow',
        otherSegments,
        startArrow: item.rec.startArrow ?? 'none',
        endArrow: item.rec.endArrow ?? 'arrow',
        style: item.rec.style,
        start: item.rec.start,
        end: item.rec.end,
      })

      const existing = nodeMap.get(item.id)
      if (existing && JSON.stringify(existing.commands) !== JSON.stringify(cmds)) {
        ops.push({
          type: 'setCommands',
          id: item.id,
          commands: cmds,
        })
      }

      // 紐づくテキストラベルと白抜きピル座布団が存在する場合、線の中央へ自動追従

   if (item.rec.labelId) {
     const labelNode = nodeMap.get(item.rec.labelId)
     if (labelNode && labelNode.kind === 'text') {
       const mid = resolveConnectorLabelPlacement(item.rec, item.points)
       const targetPos = item.rec.labelBgId
         ? { x: mid.x, y: Number((mid.y + 4.5).toFixed(2)) }
         : computeFloatingLabelPos(mid, labelNode.width ?? 40)

       const dx = targetPos.x - labelNode.x
       const dy = targetPos.y - labelNode.y


          if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
            ops.push({
              type: 'translate',
              ids: [item.rec.labelId],
              dx: Number(dx.toFixed(2)),
              dy: Number(dy.toFixed(2)),
            })
          }

          if (item.rec.labelBgId) {
            const bgNode = nodeMap.get(item.rec.labelBgId)
            if (bgNode && bgNode.kind === 'path') {
              const pillCmds = buildLabelPillCommands(mid.x, mid.y, labelNode.width ?? 40)
              if (JSON.stringify(bgNode.commands) !== JSON.stringify(pillCmds)) {
                ops.push({
                  type: 'setCommands',
                  id: item.rec.labelBgId,
                  commands: pillCmds,
                })
              }
            }
          }
        } else {
          updatedConns[item.id] = {
            ...item.rec,
            labelId: undefined,
            labelBgId: undefined,
          }
        }
      }
    }

    return { ops, updatedConns }

  }

  // コネクターの始点・終点マーカー形状を変更（複数一括も対応）
  const setConnectorArrows = async (
    connectorIds: string[],
    changes: { startArrow?: ArrowHeadStyle; endArrow?: ArrowHeadStyle },
  ) => {
    const current = doc()
    if (!current || !connectorIds.length || busy()) return

    const nextConnMap: Record<string, ConnectorRecord> = { ...connectors() }
    let changed = false

    for (const cid of connectorIds) {
      const rec = nextConnMap[cid]
      if (!rec) continue
      nextConnMap[cid] = {
        ...rec,
        ...(changes.startArrow !== undefined ? { startArrow: changes.startArrow } : {}),
        ...(changes.endArrow !== undefined ? { endArrow: changes.endArrow } : {}),
      }
      changed = true
    }

    if (!changed) return

    const { ops, updatedConns } = buildAllConnectorOps(current.scene.nodes, nextConnMap)
    setConnectors(updatedConns)
    if (ops.length > 0) {
      await edit(ops, 'コネクターの端点形状を変更しました')
    }
  }

  // コネクター中央に「白抜きピル座布団＋テキストラベル」を配置・更新・削除
  const setConnectorLabel = async (connectorId: string, rawText: string) => {
    const current = doc()
    const rec = connectors()[connectorId]
    if (!current || !rec || busy()) return

    const trimmed = rawText.trim()
    const existingLabel = rec.labelId
      ? current.scene.nodes.find((n: any) => n.id === rec.labelId)
      : null
    const existingBg = rec.labelBgId
      ? current.scene.nodes.find((n: any) => n.id === rec.labelBgId)
      : null

    // 1. 空文字が入力された場合は既存ラベルと座布団を削除
    if (!trimmed) {
      const nextConnMap = {
        ...connectors(),
        [connectorId]: { ...rec, labelId: undefined, labelBgId: undefined },
      }
      setConnectors(nextConnMap)
      const delIds = [existingLabel?.id, existingBg?.id].filter(Boolean) as string[]
      if (delIds.length > 0) {
        await edit([{ type: 'delete', ids: delIds }], 'コネクターラベルを削除しました')
      }
      return
    }

    // 2. すでにラベルが存在する場合は文言を更新し、新しい文字幅に合わせて座布団幅も自動リサイズ
    if (existingLabel) {
      if (existingLabel.text !== trimmed) {
        setBusy(true)
        try {
          let next = await applyEditorEdits(
            current,
            {
              baseRevision: current.revision,
              actor: 'human',
              operations: [
                {
                  type: 'update',
                  id: existingLabel.id,
                  changes: { text: trimmed },
                },
              ],
            },
            conversionOptions(),
          )

          if (existingBg) {
            const { ops, updatedConns } = buildAllConnectorOps(
              next.scene.nodes,
              connectors(),
            )
            if (ops.length > 0) {
              next = await applyEditorEdits(
                next,
                {
                  baseRevision: next.revision,
                  actor: 'human',
                  operations: ops,
                },
                conversionOptions(),
              )
              setConnectors(updatedConns)
            }
          }

          await syncExportAndSave(next)
          notify('コネクターラベルを更新しました')
        } catch (e: any) {
          notify(e.message || 'ラベルの更新に失敗しました', true)
        } finally {
          setBusy(false)
        }
      }
      return
    }


    // 3. 新規ラベルをコネクター中央へ生成（labelBg が true の場合のみ白抜きピル座布団を同梱）
    setBusy(true)
    try {
      const nodeMap = new Map<string, any>(current.scene.nodes.map((n: any) => [n.id, n]))
      const startBox =
        rec.start.nodeId && nodeMap.get(rec.start.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(rec.start.nodeId).commands)
          : null
      const endBox =
        rec.end.nodeId && nodeMap.get(rec.end.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(rec.end.nodeId).commands)
          : null


   const pts = resolveConnectorRoutePoints(rec, startBox, endBox)
   const mid = resolveConnectorLabelPlacement(rec, pts)
   const stamp = Date.now().toString(36)
   const useBg = Boolean(rec.labelBg)
   const bgId = useBg ? `conn-label-bg-${stamp}` : undefined
   const labelId = `conn-label-${stamp}`
   const fontFamily = pickCompatibleFont(trimmed, 'Noto Sans JP', 700)
   const escapedText = trimmed
     .replaceAll('&', '&amp;')
     .replaceAll('<', '&lt;')
     .replaceAll('>', '&gt;')
     .replaceAll('"', '&quot;')

   const estWidth = Math.max(36, trimmed.length * 10 + 18)
   const bgSvg = useBg
     ? `<rect id="${bgId}" x="${Number((mid.x - estWidth / 2).toFixed(2))}" y="${Number((mid.y - 11).toFixed(2))}" width="${estWidth}" height="22" rx="6" fill="#FFFFFF" fill-opacity="1" stroke="#CBD5E1" stroke-opacity="1" stroke-width="1.2"/>\n`
     : ''
   const pos = useBg
     ? { x: mid.x, y: Number((mid.y + 4.5).toFixed(2)) }
     : computeFloatingLabelPos(mid, estWidth - 18)

   const labelSvg = `<text id="${labelId}" x="${pos.x}" y="${pos.y}" font-family="${fontFamily}" font-size="12" font-weight="700" font-style="normal" text-anchor="middle" xml:space="preserve" fill="#1E293B" fill-opacity="1">${escapedText}</text>`



      const updatedSvg = current.sourceSvg.replace(
        /<\/svg>\s*$/i,
        `${bgSvg}${labelSvg}\n</svg>\n`,
      )
      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )

      const nextConnMap: Record<string, ConnectorRecord> = {
        ...connectors(),
        [connectorId]: { ...rec, labelId, labelBgId: bgId },
      }

      if (useBg) {
        const { ops, updatedConns } = buildAllConnectorOps(next.scene.nodes, nextConnMap)
        if (ops.length > 0) {
          next = await applyEditorEdits(
            next,
            {
              baseRevision: next.revision,
              actor: 'human',
              operations: ops,
            },
            conversionOptions(),
          )
        }
        setConnectors(updatedConns)
      } else {
        setConnectors(nextConnMap)
      }

      await syncExportAndSave(next)
      setSelectedIds(new Set([connectorId]))
      notify('コネクターにラベルを配置しました')
    } catch (e: any) {
      notify(e.message || 'ラベルの配置に失敗しました', true)
    } finally {
      setBusy(false)
    }

  }

  // コネクターラベルの白抜きピル（背景座布団）の ON / OFF を切り替え
  const toggleConnectorLabelBg = async (connectorId: string) => {
    const current = doc()
    const rec = connectors()[connectorId]
    if (!current || !rec || busy()) return

    const nextBgEnabled = !rec.labelBg
    const existingLabel = rec.labelId
      ? current.scene.nodes.find((n: any) => n.id === rec.labelId)
      : null
    const existingBg = rec.labelBgId
      ? current.scene.nodes.find((n: any) => n.id === rec.labelBgId)
      : null

    // ラベルがまだ未入力の場合はフラグだけ切り替える
    if (!existingLabel) {
      setConnectors(prev => ({
        ...prev,
        [connectorId]: { ...rec, labelBg: nextBgEnabled, labelBgId: undefined },
      }))
      notify(
        nextBgEnabled
          ? 'ラベルの白抜きピル背景を ON にしました'
          : 'ラベルの白抜きピル背景を OFF にしました',
      )
      return
    }

    // OFF にする場合：既存の白抜きピル図形を削除し、テキスト位置を線の少し上へ戻す
    if (!nextBgEnabled) {
      const nextConnMap: Record<string, ConnectorRecord> = {
        ...connectors(),
        [connectorId]: { ...rec, labelBg: false, labelBgId: undefined },
      }
      setConnectors(nextConnMap)
      const ops: any[] = []
      if (existingBg) {
        ops.push({ type: 'delete', ids: [existingBg.id] })
      }
      const { ops: followOps } = buildAllConnectorOps(current.scene.nodes, nextConnMap)
      ops.push(...followOps)
      if (ops.length > 0) {
        await edit(ops, 'ラベルの白抜きピル背景を OFF にしました')
      }
      setSelectedIds(new Set([connectorId]))
      return
    }

    // ON にする場合：既存ラベルの背面に白抜きピルを生成して最前面のテキストより1つ後ろへ配置
    setBusy(true)
    try {
      const nodeMap = new Map<string, any>(current.scene.nodes.map((n: any) => [n.id, n]))
      const startBox =
        rec.start.nodeId && nodeMap.get(rec.start.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(rec.start.nodeId).commands)
          : null
      const endBox =
        rec.end.nodeId && nodeMap.get(rec.end.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(rec.end.nodeId).commands)
          : null

      const pts = resolveConnectorRoutePoints(rec, startBox, endBox)
      const mid = resolveConnectorLabelMidpoint(rec, pts)
      const bgId = `conn-label-bg-${Date.now().toString(36)}`
      const pillW = Math.max(32, (existingLabel.width ?? 40) + 20)
      const bgSvg = `<rect id="${bgId}" x="${Number((mid.x - pillW / 2).toFixed(2))}" y="${Number((mid.y - 11).toFixed(2))}" width="${pillW}" height="22" rx="6" fill="#FFFFFF" fill-opacity="1" stroke="#CBD5E1" stroke-opacity="1" stroke-width="1.2"/>`

      const updatedSvg = current.sourceSvg.replace(/<\/svg>\s*$/i, `${bgSvg}\n</svg>\n`)
      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )

      const nextConnMap: Record<string, ConnectorRecord> = {
        ...connectors(),
        [connectorId]: { ...rec, labelBg: true, labelBgId: bgId },
      }

      // テキストをピルより前面に保ちつつ位置をピル中央へ合わせる
      const { ops: followOps, updatedConns } = buildAllConnectorOps(next.scene.nodes, nextConnMap)
      const finalOps = [...followOps, { type: 'reorder', ids: [existingLabel.id], placement: 'front' }]

      next = await applyEditorEdits(
        next,
        {
          baseRevision: next.revision,
          actor: 'human',
          operations: finalOps,
        },
        conversionOptions(),
      )
      setConnectors(updatedConns)

      await syncExportAndSave(next)
      setSelectedIds(new Set([connectorId]))
      notify('ラベルの白抜きピル背景を ON にしました')
    } catch (e: any) {
      notify(e.message || '白抜きピルの生成に失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  // カギ線コネクターの中継点手動調整モードを ON / OFF
  const toggleConnectorManualRoute = async (connectorId: string) => {
    const current = doc()
    const rec = connectors()[connectorId]
    if (!current || !rec || rec.style !== 'elbow' || busy()) return

    const nextManual = !rec.manualRoute
    const nodeMap = new Map<string, any>(current.scene.nodes.map((n: any) => [n.id, n]))
    const startBox =
      rec.start.nodeId && nodeMap.get(rec.start.nodeId)?.kind === 'path'
        ? computePathBox(nodeMap.get(rec.start.nodeId).commands)
        : null
    const endBox =
      rec.end.nodeId && nodeMap.get(rec.end.nodeId)?.kind === 'path'
        ? computePathBox(nodeMap.get(rec.end.nodeId).commands)
        : null

    // ON にする際は現在のオートルーティング経由点を初期中継点としてスナップショット保存
    const initialWaypoints = nextManual
      ? computeConnectorPoints(rec.start, rec.end, 'elbow', startBox, endBox)
      : undefined

    const nextConnMap: Record<string, ConnectorRecord> = {
      ...connectors(),
      [connectorId]: {
        ...rec,
        manualRoute: nextManual,
        waypoints: initialWaypoints,
      },
    }

    const { ops, updatedConns } = buildAllConnectorOps(current.scene.nodes, nextConnMap)
    setConnectors(updatedConns)
    if (ops.length > 0) {
      await edit(
        ops,
        nextManual ? '中継点の手動調整を ON にしました' : 'オートルーティングに戻しました',
      )
    } else {
      notify(nextManual ? '中継点の手動調整を ON にしました' : 'オートルーティングに戻しました')
    }
    // コネクターの選択状態を確実に維持（オレンジ色のひし形ハンドルを即時表示）
    setSelectedIds(new Set([connectorId]))
  }

  // ドラッグ操作で確定した新しい中継点配列を保存
  const updateConnectorWaypoints = async (connectorId: string, waypoints: [number, number][]) => {
    const current = doc()
    const rec = connectors()[connectorId]
    if (!current || !rec || busy()) return

    const nextConnMap: Record<string, ConnectorRecord> = {
      ...connectors(),
      [connectorId]: {
        ...rec,
        manualRoute: true,
        waypoints,
      },
    }

    const { ops, updatedConns } = buildAllConnectorOps(current.scene.nodes, nextConnMap)
    setConnectors(updatedConns)
    if (ops.length > 0) {
      await edit(ops)
    }
    setSelectedIds(new Set([connectorId]))
  }

  // 全コネクターの最新ルートと交差飛び越し（lineJump）を再計算して update オペレーション配列を返す
  const buildAllConnectorOps__ = (
    sceneNodes: any[],
    connMap: Record<string, ConnectorRecord>,
    useLineJump = lineJump(),
  ) => {
    const nodeMap = new Map<string, any>(sceneNodes.map((n: any) => [n.id, n]))
    const updatedConns: Record<string, ConnectorRecord> = { ...connMap }
    const routedList: {
      id: string
      points: [number, number][]
      segments: LineSegment[]
    }[] = []

    for (const rec of Object.values(connMap)) {
      const connNode = nodeMap.get(rec.id)
      if (!connNode || connNode.kind !== 'path') continue

      let nextStart = { ...rec.start }
      let nextEnd = { ...rec.end }
      /*
      if (rec.start.nodeId) {
        const target = nodeMap.get(rec.start.nodeId);
        if (target && target.kind === "path") {
          const p = getNodePorts(computePathBox(target.commands))[
            rec.start.port
          ];
          nextStart = { ...nextStart, x: p.x, y: p.y };
        }
      }
      if (rec.end.nodeId) {
        const target = nodeMap.get(rec.end.nodeId);
        if (target && target.kind === "path") {
          const p = getNodePorts(computePathBox(target.commands))[rec.end.port];
          nextEnd = { ...nextEnd, x: p.x, y: p.y };
        }
      }
*/
      if (rec.start.nodeId) {
        const target = nodeMap.get(rec.start.nodeId)
        if (target && target.kind === 'path') {
          const p = resolvePortPosition(
            computePathBox(target.commands),
            rec.start.port,
            rec.start.t ?? 0.5,
          )
          nextStart = { ...nextStart, x: p.x, y: p.y }
        }
      }
      if (rec.end.nodeId) {
        const target = nodeMap.get(rec.end.nodeId)
        if (target && target.kind === 'path') {
          const p = resolvePortPosition(
            computePathBox(target.commands),
            rec.end.port,
            rec.end.t ?? 0.5,
          )
          nextEnd = { ...nextEnd, x: p.x, y: p.y }
        }
      }

      updatedConns[rec.id] = { ...rec, start: nextStart, end: nextEnd }

      const startBox =
        nextStart.nodeId && nodeMap.get(nextStart.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(nextStart.nodeId).commands)
          : null
      const endBox =
        nextEnd.nodeId && nodeMap.get(nextEnd.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(nextEnd.nodeId).commands)
          : null

      const pts = computeConnectorPoints(nextStart, nextEnd, rec.style, startBox, endBox)
      routedList.push({
        id: rec.id,
        points: pts,
        segments: extractSegments(pts),
      })
    }

    const ops: any[] = []
    for (const item of routedList) {
      const otherSegments = routedList
        .filter(other => other.id !== item.id)
        .flatMap(other => other.segments)

      const cmds = buildConnectorCommands(item.points, 11, {
        lineJump: useLineJump,
        otherSegments,
      })

      const existing = nodeMap.get(item.id)
      if (existing && JSON.stringify(existing.commands) !== JSON.stringify(cmds)) {
        ops.push({
          type: 'setCommands',
          id: item.id,
          commands: cmds,
        })
      }
    }

    return { ops, updatedConns }
  }

  // 交差飛び越し記法（Line Jump）の ON / OFF 切り替え
  const toggleLineJump = async () => {
    const nextVal = !lineJump()
    setLineJump(nextVal)
    try {
      localStorage.setItem(LINE_JUMP_STORAGE_KEY, String(nextVal))
    } catch {
      // ignore
    }

    const current = doc()
    if (!current || Object.keys(connectors()).length === 0) {
      notify(
        nextVal
          ? 'コネクター交差の飛び越し記法を ON にしました'
          : 'コネクター交差の飛び越し記法を OFF にしました',
      )
      return
    }

    const { ops, updatedConns } = buildAllConnectorOps(current.scene.nodes, connectors(), nextVal)
    setConnectors(updatedConns)
    if (ops.length > 0) {
      await edit(
        ops,
        nextVal ? '交差の飛び越し記法を ON にしました' : '交差の飛び越し記法を OFF にしました',
      )
    } else {
      notify(
        nextVal
          ? 'コネクター交差の飛び越し記法を ON にしました'
          : 'コネクター交差の飛び越し記法を OFF にしました',
      )
    }
  }

  // 初期化（保存済みセッションがあれば復元）
  const initialize = async () => {
    setBusy(true)
    try {
      await preloadBundledFonts()
      const savedRaw = localStorage.getItem(STORAGE_KEY)
      if (savedRaw) {
        const saved = JSON.parse(savedRaw)

        try {
          const savedConn = localStorage.getItem(CONNECTOR_STORAGE_KEY)
          if (savedConn) setConnectors(JSON.parse(savedConn))
          const savedPorts = localStorage.getItem(PORT_COUNTS_STORAGE_KEY)
          if (savedPorts) setNodePortCounts(JSON.parse(savedPorts))
        } catch {
          // ignore
        }

        const restored = await validateEditorDocument(saved.document, conversionOptions())
        await syncExportAndSave(restored, saved.name || 'Restored.svg')
        return
      }
      const initial = await createEditorDocument(DEFAULT_SVG, conversionOptions())
      await syncExportAndSave(initial, 'Init.svg')
    } catch (e: any) {
      const fallback = await createEditorDocument(DEFAULT_SVG, { fonts: [] })
      await syncExportAndSave(fallback, 'Init.svg')
      notify(e.message || '初期スライドを読み込みました', false)
    } finally {
      setBusy(false)
    }
  }

  const show_sample = async () => {
    if (busy()) return
    setBusy(true)
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(CONNECTOR_STORAGE_KEY)
      setConnectors({})
      setConnectorMode(null)
      localStorage.removeItem(PORT_COUNTS_STORAGE_KEY)
      setNodePortCounts({})

      setSelectedIds(new Set<string>())
      setActiveExample(null)
      setZoom('fit')

      const initial = await createEditorDocument(SAMPLE_SVG, conversionOptions())

      await syncExportAndSave(initial, 'Sample.svg')
      notify('セッションをリセットして初期スライドに戻しました')
    } catch (e: any) {
      notify(e.message || 'リセットに失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  // 編集トランザクション実行（接続中コネクターの自動追従＋交差飛び越し更新付き）
  const edit = async (operations: any[], successMessage?: string) => {
    const current = doc()
    if (!current || busy()) return false
    setBusy(true)
    try {
      let next = await applyEditorEdits(
        current,
        { baseRevision: current.revision, actor: 'human', operations },
        conversionOptions(),
      )

      // 移動・リサイズ・回転・頂点変更・削除があった場合、接続中コネクターと交差ブリッジを自動追従させる
      const hasGeomOrDeleteOp = operations.some(op =>
        ['translate', 'scale', 'scaleXY', 'rotate', 'setCommands', 'delete'].includes(op.type),
      )
      const connMap = connectors()

      if (hasGeomOrDeleteOp && Object.keys(connMap).length > 0) {
        const { ops: followOps, updatedConns } = buildAllConnectorOps(next.scene.nodes, connMap)

        if (followOps.length > 0) {
          next = await applyEditorEdits(
            next,
            {
              baseRevision: next.revision,
              actor: 'human',
              operations: followOps,
            },
            conversionOptions(),
          )
          setConnectors(updatedConns)
        }
      }

      await syncExportAndSave(next)
      if (successMessage) notify(successMessage)
      return true
    } catch (e: any) {
      notify(e.message || '変更の適用に失敗しました', true)
      return false
    } finally {
      setBusy(false)
    }
  }

  const undo = async () => {
    const current = doc()
    if (!current || !canUndo() || busy()) return
    setBusy(true)
    try {
      const next = await undoEditorEdit(
        current,
        { baseRevision: current.revision },
        conversionOptions(),
      )
      await syncExportAndSave(next)
    } catch (e: any) {
      notify(e.message, true)
    } finally {
      setBusy(false)
    }
  }

  const redo = async () => {
    const current = doc()
    if (!current || !canRedo() || busy()) return
    setBusy(true)
    try {
      const next = await redoEditorEdit(
        current,
        { baseRevision: current.revision },
        conversionOptions(),
      )
      await syncExportAndSave(next)
    } catch (e: any) {
      notify(e.message, true)
    } finally {
      setBusy(false)
    }
  }
  // 登録済みフォントの中から、指定テキストの全文字・ウェイトを描画できるフォントを自動選択する
  const pickCompatibleFont = (
    text: string,
    requestedFamily: string,
    weight: 400 | 700 = 400,
  ): string => {
    const registered = fonts()
    if (!registered.length) return requestedFamily || 'Noto Sans JP'

    const cleanRequested = requestedFamily.trim().replace(/^(['"])(.*)\1$/, '$2')

    const parsedEntries = registered.map(spec => {
      try {
        return { spec, font: create(Buffer.from(spec.bytes)) }
      } catch {
        return { spec, font: null }
      }
    })

    const hasAllGlyphs = (font: any) => {
      if (!font) return false
      for (const ch of text) {
        const cp = ch.codePointAt(0)
        if (cp !== undefined && !font.hasGlyphForCodePoint(cp)) {
          return false
        }
      }
      return true
    }

    // 1. 元の指定フォント＋指定ウェイトが登録済みかつ全文字対応ならそのまま使う
    const exactMatch = parsedEntries.find(
      e =>
        e.spec.family.toLowerCase() === cleanRequested.toLowerCase() &&
        e.spec.weight === weight &&
        hasAllGlyphs(e.font),
    )
    if (exactMatch) return exactMatch.spec.family

    // 2. 指定ウェイト＋全文字（日本語含む）に対応している登録済みフォントを優先選択
    const capableWithWeight = parsedEntries.find(
      e => e.spec.weight === weight && hasAllGlyphs(e.font),
    )
    if (capableWithWeight) return capableWithWeight.spec.family

    // 3. ウェイト問わず全文字に対応しているフォントをフォールバック選択
    const capable = parsedEntries.find(e => hasAllGlyphs(e.font))
    if (capable) return capable.spec.family

    return registered[0].family
  }


  // SVG / D2 / Project JSON インポート
  const importFile = async (file: File) => {
    if (!file || busy()) return
    setBusy(true)
    try {
      const rawText = await file.text()
      const isProject = /\.json$/i.test(file.name)
      const isD2 = /\.(d2|txt)$/i.test(file.name)

      let parsedJson: any = null
      let restoredConnectors: Record<string, ConnectorRecord> = {}
      let restoredPortCounts: Record<string, number> = {}
      let restoredLineJump: boolean | undefined = undefined

      if (isProject) {
        parsedJson = JSON.parse(rawText)
        if (parsedJson && typeof parsedJson === 'object' && parsedJson.studioMeta) {
          restoredConnectors = parsedJson.studioMeta.connectors ?? {}
          restoredPortCounts = parsedJson.studioMeta.nodePortCounts ?? {}
          if (typeof parsedJson.studioMeta.lineJump === 'boolean') {
            restoredLineJump = parsedJson.studioMeta.lineJump
          }
          // コアの validateEditorDocument に渡す前に studioMeta を分離
          const { studioMeta: _ignored, ...coreDoc } = parsedJson
          parsedJson = coreDoc
        }
      }

      let svgSource = rawText

      if (isD2) {
        const d2Converted = convertD2ToEditorData(rawText, (txt, ff, w) =>
          pickCompatibleFont(txt, ff, w),
        )
        svgSource = d2Converted.svg
        restoredConnectors = d2Converted.connectors
        restoredPortCounts = d2Converted.nodePortCounts
	setD2Code(rawText)
      } else if (!isProject) {
        svgSource = inlineSvgStyles(rawText, (txt, ff, w) => pickCompatibleFont(txt, ff, w))
      }



      const candidate = isProject
        ? await validateEditorDocument(parsedJson, conversionOptions())
        : await createEditorDocument(svgSource, conversionOptions())

      const current = doc()
      let next = current
        ? await replaceEditorDocument(
            current,
            candidate,
            { baseRevision: current.revision },
            conversionOptions(),
          )
        : candidate

      // コネクター接続情報・接続ポイント数・飛び越し設定を復元
      const hasConnectors = isProject || isD2
      setConnectors(hasConnectors ? restoredConnectors : {})
      //setNodePortCounts(isProject ? restoredPortCounts : {})
      setNodePortCounts(hasConnectors ? restoredPortCounts : {})

      if (isProject && restoredLineJump !== undefined) {
        setLineJump(restoredLineJump)
      }

      // D2ロード時は全コネクターの交差ブリッジとラベル位置を自動調整
      if (isD2 && Object.keys(restoredConnectors).length > 0) {
        const { ops, updatedConns } = buildAllConnectorOps(next.scene.nodes, restoredConnectors)
        if (ops.length > 0) {
          next = await applyEditorEdits(
            next,
            {
              baseRevision: next.revision,
              actor: 'human',
              operations: ops,
            },
            conversionOptions(),
          )
        }
        setConnectors(updatedConns)
      }

      try {
localStorage.setItem(
  PORT_COUNTS_STORAGE_KEY,
  JSON.stringify(hasConnectors ? restoredPortCounts : {}),
)

      } catch {
        // ignore
      }

      await syncExportAndSave(next, file.name)
      setActiveExample(null)

      notify(
        isProject
          ? 'プロジェクトを開きました'
          : isD2
            ? `D2コードをインポートしました（コネクター ${Object.keys(restoredConnectors).length}本）`
            : 'SVGをインポートしました',
      )
    } catch (e: any) {
      notify(e.message || 'ファイルの読み込みに失敗しました', true)
    } finally {
      setBusy(false)
    }
  }
  // examples/ 内のサンプル（.svg / .d2）をID指定で読み込む
  const loadExample = async (exampleId: string) => {
    if (!exampleId || busy()) return
    const item = EXAMPLE_LIST.find(ex => ex.id === exampleId)
    if (!item) return

    setBusy(true)
    try {
      const isD2 = /\.d2$/i.test(item.id)
      let svgSource = item.source
      let restoredConnectors: Record<string, ConnectorRecord> = {}
      let restoredPortCounts: Record<string, number> = {}

      if (isD2) {
        const d2Converted = convertD2ToEditorData(item.source, (txt, ff, w) =>
          pickCompatibleFont(txt, ff, w),
        )
        svgSource = d2Converted.svg
        restoredConnectors = d2Converted.connectors
        restoredPortCounts = d2Converted.nodePortCounts
        setD2Code(item.source)
      } else {
        svgSource = inlineSvgStyles(item.source, (txt, ff, w) =>
          pickCompatibleFont(txt, ff, w),
        )
      }

      const candidate = await createEditorDocument(svgSource, conversionOptions())
      const current = doc()
      let next = current
        ? await replaceEditorDocument(
            current,
            candidate,
            { baseRevision: current.revision },
            conversionOptions(),
          )
        : candidate

      setConnectors(isD2 ? restoredConnectors : {})
      setNodePortCounts(isD2 ? restoredPortCounts : {})
      try {
        localStorage.setItem(
          PORT_COUNTS_STORAGE_KEY,
          JSON.stringify(isD2 ? restoredPortCounts : {}),
        )
      } catch {
        // ignore
      }

      if (isD2 && Object.keys(restoredConnectors).length > 0) {
        const { ops, updatedConns } = buildAllConnectorOps(
          next.scene.nodes,
          restoredConnectors,
        )
        if (ops.length > 0) {
          next = await applyEditorEdits(
            next,
            {
              baseRevision: next.revision,
              actor: 'human',
              operations: ops,
            },
            conversionOptions(),
          )
        }
        setConnectors(updatedConns)
      }

      const fileName = item.id.split('/').pop() || item.id
      await syncExportAndSave(next, fileName)
      setActiveExample(item.id)

      notify(`サンプルを読み込みました: ${item.label}`)
    } catch (e: any) {
      notify(e.message || 'サンプルの読み込みに失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  const stepExample = async (delta: -1 | 1, folder?: string) => {
    const targetList = folder
      ? EXAMPLE_LIST.filter(ex => ex.folder === folder)
      : EXAMPLE_LIST
    if (!targetList.length || busy()) return

    const currentId = activeExample()
    const idx = currentId ? targetList.findIndex(ex => ex.id === currentId) : -1

    const nextIdx =
      idx === -1
        ? delta === 1
          ? 0
          : targetList.length - 1
        : (idx + delta + targetList.length) % targetList.length

    await loadExample(targetList[nextIdx].id)
  }


// D2コードエディタ内のライブプレビュー用SVGを同期生成
const renderD2PreviewSvg = (code: string): string => {
  const { svg } = convertD2ToEditorData(code, (txt, ff, w) =>
    pickCompatibleFont(txt, ff, w),
  )
  return svg
}

  // D2コードエディタの内容をメインキャンバスへ反映
  const applyD2Code = async (code: string, title = 'diagram.d2'): Promise<boolean> => {
    if (!code.trim() || busy()) return false
    setBusy(true)
    try {
      const d2Converted = convertD2ToEditorData(code, (txt, ff, w) =>
        pickCompatibleFont(txt, ff, w),
      )
      const candidate = await createEditorDocument(d2Converted.svg, conversionOptions())
      const current = doc()
      let next = current
        ? await replaceEditorDocument(
            current,
            candidate,
            { baseRevision: current.revision },
            conversionOptions(),
          )
        : candidate

      setD2Code(code)
      setConnectors(d2Converted.connectors)
      setNodePortCounts(d2Converted.nodePortCounts)
      try {
        localStorage.setItem(
          PORT_COUNTS_STORAGE_KEY,
          JSON.stringify(d2Converted.nodePortCounts),
        )
      } catch {
        // ignore
      }

      if (Object.keys(d2Converted.connectors).length > 0) {
        const { ops, updatedConns } = buildAllConnectorOps(
          next.scene.nodes,
          d2Converted.connectors,
        )
        if (ops.length > 0) {
          next = await applyEditorEdits(
            next,
            {
              baseRevision: next.revision,
              actor: 'human',
              operations: ops,
            },
            conversionOptions(),
          )
        }
        setConnectors(updatedConns)
      }

      await syncExportAndSave(next, title)
      setActiveExample(null)
      notify(
        `D2コードをキャンバスへ反映しました（コネクター ${Object.keys(d2Converted.connectors).length}本）`,
      )
      return true
    } catch (e: any) {
      notify(e.message || 'D2コードの反映に失敗しました', true)
      return false
    } finally {
      setBusy(false)
    }
  }


  // TTF / OTF フォントファイルの登録（fontkit でメタデータを自動抽出）
  const addFontFile = async (file: File) => {
    setBusy(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const parsed = create(Buffer.from(bytes))
      const weight = parsed['OS/2']?.usWeightClass === 700 ? 700 : 400
      const isItalic = Boolean(
        parsed.italicAngle || parsed.head?.macStyle?.italic || parsed['OS/2']?.fsSelection?.italic,
      )
      const style = isItalic ? 'italic' : 'normal'

      const newSpec: LoadedFontSpec = {
        family: parsed.familyName,
        bytes,
        weight,
        style,
      }

      const filtered = fonts().filter(
        f =>
          !(
            f.family.toLowerCase() === newSpec.family.toLowerCase() &&
            f.weight === newSpec.weight &&
            f.style === newSpec.style
          ),
      )
      setFonts([...filtered, newSpec])
      notify(`フォント登録完了: ${newSpec.family} (${weight} / ${style})`)
    } catch (e: any) {
      notify(`フォントの読み込みに失敗しました: ${e.message}`, true)
    } finally {
      setBusy(false)
    }
  }

  // 各種エクスポート（PPTX / SVG / Project JSON / ZIP）
  const downloadFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.append(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
  }

  const exportArtifact = async (type: 'pptx' | 'svg' | 'json' | 'zip') => {
    const current = doc()
    if (!current || busy()) return
    setBusy(true)
    try {
      const result = await exportEditorDocument(current, conversionOptions())
      if (type === 'pptx') {
        downloadFile(
          new Blob([result.pptx], {
            type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          }),
          'editable.pptx',
        )
      } else if (type === 'svg') {
        downloadFile(
          new Blob([result.normalizedSvg], {
            type: 'image/svg+xml;charset=utf-8',
          }),
          'updated.svg',
        )
      } else if (type === 'json') {
        const payload = {
          ...current,
          studioMeta: {
            connectors: connectors(),
            nodePortCounts: nodePortCounts(),
            lineJump: lineJump(),
          },
        }
        downloadFile(
          new Blob([JSON.stringify(payload, null, 2)], {
            type: 'application/json',
          }),
          'project.json',
        )
      } else if (type === 'zip') {
        const zip = new JSZip()
        const payload = {
          ...current,
          studioMeta: {
            connectors: connectors(),
            nodePortCounts: nodePortCounts(),
            lineJump: lineJump(),
          },
        }
        zip.file('source.svg', current.sourceSvg)
        zip.file('updated.svg', result.normalizedSvg)
        zip.file('editable.pptx', result.pptx)
        zip.file('project.json', JSON.stringify(payload, null, 2))
        zip.file('report.json', JSON.stringify(result.manifest, null, 2))
        const blob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE',
        })
        downloadFile(blob, 'edited-slide.zip')
      }

      notify('ダウンロードを開始しました')
    } catch (e: any) {
      notify(e.message || 'エクスポートに失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  const selectObject = (id: string | null, additive = false) => {
    if (id === null) {
      setSelectedIds(new Set())
      return
    }

    // 同じグループに属するIDをすべて収集
    const prefix = getGroupPrefix(id)
    const groupMemberIds = prefix
      ? nodes()
          .filter((n: any) => n.id.startsWith(prefix))
          .map((n: any) => n.id)
      : [id]

    setSelectedIds(prev => {
      const next = new Set(additive ? prev : [])
      const isAlreadySelected = groupMemberIds.every(mid => next.has(mid))
      if (additive && isAlreadySelected) {
        groupMemberIds.forEach(mid => next.delete(mid))
      } else {
        groupMemberIds.forEach(mid => next.add(mid))
      }
      return next
    })
  }

  // 既存セッションをリセットして初期スライドに戻す
  const resetSession = async () => {
    if (busy()) return
    setBusy(true)
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(CONNECTOR_STORAGE_KEY)
      setConnectors({})
      setConnectorMode(null)
      localStorage.removeItem(PORT_COUNTS_STORAGE_KEY)
      setNodePortCounts({})

      setSelectedIds(new Set<string>())
      setActiveExample(null)
      setZoom('fit')
      const initial = await createEditorDocument(DEFAULT_SVG, conversionOptions())
      await syncExportAndSave(initial, 'Sample.svg')
      notify('セッションをリセットして初期スライドに戻しました')
    } catch (e: any) {
      notify(e.message || 'リセットに失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  let addCount = 0

  // キャンバス中央に新規図形・テキストを追加する
  const addObject = async (kind: AddShapeKind) => {
    const current = doc()
    if (!current || busy()) return
    setBusy(true)
    try {
      const w = current.scene?.width ?? 960
      const h = current.scene?.height ?? 540
      const offset = (addCount++ % 6) * 18
      const cx = Math.round(w / 2) + offset
      const cy = Math.round(h / 2) + offset
      const uid = `${kind}-${Date.now().toString(36)}`

      const shapes: Record<AddShapeKind, { svg: string; label: string }> = {
        text: {
          label: 'テキスト',
          svg: `<text id="${uid}" x="${cx}" y="${cy}" font-family="${pickCompatibleFont('新規テキスト', 'Noto Sans JP', 700)}" font-size="20" font-weight="700" font-style="normal" text-anchor="middle" fill="#1E293B" fill-opacity="1">新規テキスト</text>`,
        },
        rect: {
          label: '矩形',
          svg: `<rect id="${uid}" x="${cx - 90}" y="${cy - 45}" width="180" height="90" fill="#EFF6FF" fill-opacity="1" stroke="#2563EB" stroke-opacity="1" stroke-width="2"/>`,
        },
        'round-rect': {
          label: '角丸ボックス',
          svg: `<rect id="${uid}" x="${cx - 90}" y="${cy - 45}" width="180" height="90" rx="14" fill="#F0FDFA" fill-opacity="1" stroke="#0D9488" stroke-opacity="1" stroke-width="2"/>`,
        },
        circle: {
          label: '円',
          svg: `<circle id="${uid}" cx="${cx}" cy="${cy}" r="48" fill="#FFF7ED" fill-opacity="1" stroke="#EA580C" stroke-opacity="1" stroke-width="2"/>`,
        },
        diamond: {
          label: 'ひし形（分岐）',
          svg: `<polygon id="${uid}" points="${cx},${cy - 50} ${cx + 75},${cy} ${cx},${cy + 50} ${cx - 75},${cy}" fill="#FEFCE8" fill-opacity="1" stroke="#CA8A04" stroke-opacity="1" stroke-width="2"/>`,
        },
        callout: {
          label: '吹き出し',
          svg: `<path id="${uid}" d="M ${cx - 85} ${cy - 42} H ${cx + 85} V ${cy + 24} H ${cx + 12} L ${cx - 8} ${cy + 44} L ${cx - 8} ${cy + 24} H ${cx - 85} Z" fill="#F8FAFC" fill-opacity="1" stroke="#475569" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        },
        line: {
          label: '直線',
          svg: `<line id="${uid}" x1="${cx - 80}" y1="${cy}" x2="${cx + 80}" y2="${cy}" stroke="#475569" stroke-opacity="1" stroke-width="2.5" stroke-linecap="round"/>`,
        },
        arrow: {
          label: '矢印',
          svg: `<path id="${uid}" d="M ${cx - 80} ${cy} L ${cx + 68} ${cy} M ${cx + 68} ${cy - 7} L ${cx + 80} ${cy} L ${cx + 68} ${cy + 7} Z" fill="#475569" fill-opacity="1" stroke="#475569" stroke-opacity="1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
        },
        'double-arrow': {
          label: '双方向矢印',
          svg: `<path id="${uid}" d="M ${cx - 68} ${cy} L ${cx + 68} ${cy} M ${cx - 68} ${cy - 7} L ${cx - 80} ${cy} L ${cx - 68} ${cy + 7} Z M ${cx + 68} ${cy - 7} L ${cx + 80} ${cy} L ${cx + 68} ${cy + 7} Z" fill="#475569" fill-opacity="1" stroke="#475569" stroke-opacity="1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
        },
        'dashed-arrow': {
          label: '破線矢印',
          svg: `<path id="${uid}" d="M ${cx - 80} ${cy} L ${cx + 68} ${cy} M ${cx + 68} ${cy - 7} L ${cx + 80} ${cy} L ${cx + 68} ${cy + 7} Z" fill="#475569" fill-opacity="1" stroke="#475569" stroke-opacity="1" stroke-width="2.5" stroke-dasharray="6 6" stroke-linecap="round" stroke-linejoin="round"/>`,
        },
        ellipse: {
          label: '楕円',
          svg: `<ellipse id="${uid}" cx="${cx}" cy="${cy}" rx="85" ry="48" fill="#FDF2F8" fill-opacity="1" stroke="#DB2777" stroke-opacity="1" stroke-width="2"/>`,
        },
        triangle: {
          label: '三角形',
          svg: `<polygon id="${uid}" points="${cx},${cy - 52} ${cx + 68},${cy + 48} ${cx - 68},${cy + 48}" fill="#F0FDF4" fill-opacity="1" stroke="#16A34A" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        },
        parallelogram: {
          label: '平行四辺形（入出力）',
          svg: `<polygon id="${uid}" points="${cx - 65},${cy - 45} ${cx + 90},${cy - 45} ${cx + 65},${cy + 45} ${cx - 90},${cy + 45}" fill="#EEF2FF" fill-opacity="1" stroke="#4F46E5" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        },
        hexagon: {
          label: '六角形（準備・プロセス）',
          svg: `<polygon id="${uid}" points="${cx - 58},${cy - 46} ${cx + 58},${cy - 46} ${cx + 88},${cy} ${cx + 58},${cy + 46} ${cx - 58},${cy + 46} ${cx - 88},${cy}" fill="#F5F3FF" fill-opacity="1" stroke="#7C3AED" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        },
        cylinder: {
          label: '円柱（データベース）',
          svg: `<path id="${uid}" d="M ${cx - 52} ${cy - 42} A 52 16 0 0 1 ${cx + 52} ${cy - 42} V ${cy + 42} A 52 16 0 0 1 ${cx - 52} ${cy + 42} Z M ${cx - 52} ${cy - 42} A 52 16 0 0 0 ${cx + 52} ${cy - 42}" fill="#ECFEFF" fill-opacity="1" stroke="#0891B2" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        },
        star: {
          label: '星形',
          svg: `<polygon id="${uid}" points="${cx},${cy - 54} ${cx + 16},${cy - 18} ${cx + 54},${cy - 14} ${cx + 25},${cy + 12} ${cx + 34},${cy + 50} ${cx},${cy + 30} ${cx - 34},${cy + 50} ${cx - 25},${cy + 12} ${cx - 54},${cy - 14} ${cx - 16},${cy - 18}" fill="#FEFCE8" fill-opacity="1" stroke="#EAB308" stroke-opacity="1" stroke-width="2" stroke-linejoin="round"/>`,
        },
        brace: {
          label: 'ブレース括弧（グループ化）',
          svg: `<path id="${uid}" d="M ${cx - 12} ${cy - 65} C ${cx + 4} ${cy - 65} ${cx + 4} ${cy - 50} ${cx + 4} ${cy - 32} L ${cx + 4} ${cy - 12} C ${cx + 4} ${cy - 4} ${cx + 10} ${cy} ${cx + 18} ${cy} C ${cx + 10} ${cy} ${cx + 4} ${cy + 4} ${cx + 4} ${cy + 12} L ${cx + 4} ${cy + 32} C ${cx + 4} ${cy + 50} ${cx + 4} ${cy + 65} ${cx - 12} ${cy + 65}" fill="none" stroke="#475569" stroke-opacity="1" stroke-width="2.5" stroke-linecap="round"/>`,
        },
        'elbow-arrow': {
          label: 'カギ線矢印（クランク）',
          svg: `<path id="${uid}" d="M ${cx - 80} ${cy - 35} H ${cx} V ${cy + 35} H ${cx + 68} M ${cx + 68} ${cy + 28} L ${cx + 80} ${cy + 35} L ${cx + 68} ${cy + 42} Z" fill="none" stroke="#475569" stroke-opacity="1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
        },
      }

      const chosen = shapes[kind]
      const updatedSvg = current.sourceSvg.replace(/<\/svg>\s*$/i, `${chosen.svg}\n</svg>\n`)
      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      const next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )

      await syncExportAndSave(next)
      setSelectedIds(new Set([uid]))
      notify(`${chosen.label}を追加しました`)
    } catch (e: any) {
      notify(e.message || 'オブジェクトの追加に失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  // D2風コンテナ枠プリセットをグループ化した状態で追加（親枠は自動最背面配置）
  const addContainer = async (kind: ContainerPresetKind) => {
    const current = doc()
    if (!current || busy()) return
    const spec = CONTAINER_PRESETS.find(p => p.kind === kind)
    if (!spec) return

    setBusy(true)
    try {
      const w = current.scene?.width ?? 960
      const h = current.scene?.height ?? 540
      const offset = (addCount++ % 6) * 20
      const cx = Math.round(w / 2) + offset
      const cy = Math.round(h / 2) + offset
      const groupPrefix = `grp-${Date.now().toString(36)}--`

      const { svg, ids } = spec.buildSvg({
        groupPrefix,
        cx,
        cy,
        pickFont: (txt, ff, weight) => pickCompatibleFont(txt, ff, weight),
      })

      const updatedSvg = current.sourceSvg.replace(/<\/svg>\s*$/i, `${svg}\n</svg>\n`)
      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )

      // VPCやゾーン等の親枠コンテナは、既存図形を隠さないよう自動的に最背面へ移動
      if (spec.placeAtBack && ids.length > 0) {
        next = await applyEditorEdits(
          next,
          {
            baseRevision: next.revision,
            actor: 'human',
            operations: [{ type: 'reorder', ids, placement: 'back' }],
          },
          conversionOptions(),
        )
      }

      await syncExportAndSave(next)
      setSelectedIds(new Set(ids))
      notify(`${spec.label}を追加しました（ダブルクリックでタイトル等を個別編集できます）`)
    } catch (e: any) {
      notify(e.message || 'コンテナの追加に失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

// システム構成図用ベクターアイコン（カード＋アイコン＋ラベルのグループ）を追加
const addDiagramIcon = async (kind: DiagramIconKind) => {
  const current = doc()
  if (!current || busy()) return
  const spec = DIAGRAM_ICONS.find(item => item.kind === kind)
  if (!spec) return

  setBusy(true)
  try {
    const w = current.scene?.width ?? 960
    const h = current.scene?.height ?? 540
    const offset = (addCount++ % 6) * 18
    const cx = Math.round(w / 2) + offset
    const cy = Math.round(h / 2) + offset
    const groupPrefix = `grp-${Date.now().toString(36)}--`

    const { svg, ids } = buildDiagramIconNodeSvg({
      spec,
      groupPrefix,
      cx,
      cy,
      pickFont: (txt, ff, weight) => pickCompatibleFont(txt, ff, weight),
    })

    const updatedSvg = current.sourceSvg.replace(/<\/svg>\s*$/i, `${svg}\n</svg>\n`)
    const candidate = await createEditorDocument(updatedSvg, conversionOptions())
    const next = await replaceEditorDocument(
      current,
      candidate,
      { baseRevision: current.revision },
      conversionOptions(),
    )

    await syncExportAndSave(next)
    setSelectedIds(new Set(ids))
    notify(`${spec.label} アイコンを追加しました（ダブルクリックでラベル変更できます）`)
  } catch (e: any) {
    notify(e.message || '構成図アイコンの追加に失敗しました', true)
  } finally {
    setBusy(false)
  }
}

  // グループ化を解除せずに、グループ内の特定1要素だけを選択状態にする（ダブルクリック編集用）
  const selectSingleMember = (id: string) => {
    setSelectedIds(new Set([id]))
  }

  // 図形の重なり順序を変更する（最前面 / 1つ前面 / 1つ背面 / 最背面）
  const moveLayerOrder = async (
    direction: 'front' | 'forward' | 'backward' | 'back',
    targetIds?: string[],
  ) => {
    const ids = targetIds ?? [...selectedIds()]
    if (!ids.length || busy()) return

    if (direction === 'front' || direction === 'back') {
      await edit([{ type: 'reorder', ids, placement: direction }])
      return
    }

    const currentNodes = nodes()
    const idSet = new Set(ids)
    const nextOrder = [...currentNodes]

    if (direction === 'forward') {
      for (let i = nextOrder.length - 2; i >= 0; i--) {
        if (idSet.has(nextOrder[i].id) && !idSet.has(nextOrder[i + 1].id)) {
          ;[nextOrder[i], nextOrder[i + 1]] = [nextOrder[i + 1], nextOrder[i]]
        }
      }
    } else if (direction === 'backward') {
      for (let i = 1; i < nextOrder.length; i++) {
        if (idSet.has(nextOrder[i].id) && !idSet.has(nextOrder[i - 1].id)) {
          ;[nextOrder[i], nextOrder[i - 1]] = [nextOrder[i - 1], nextOrder[i]]
        }
      }
    }

    if (nextOrder.every((n, idx) => n.id === currentNodes[idx].id)) return

    const operations = nextOrder.map(n => ({
      type: 'reorder',
      ids: [n.id],
      placement: 'front',
    }))
    await edit(operations)
  }
  // IDからグループプレフィックス（grp-xxxx--）を取得
  const getGroupPrefix = (id: string): string | null => {
    const match = id.match(/^(grp-[a-z0-9-]+--)/)
    return match ? match[1] : null
  }


  // 選択中オブジェクトをグループ化（Ctrl+G）
  const groupSelected = async () => {
    const current = doc()
    const targets = selectedNodes()
    if (!current || targets.length < 2 || busy()) return

    setBusy(true)
    try {
      const groupPrefix = `grp-${Date.now().toString(36)}--`
      const targetIdSet = new Set(targets.map((n: any) => n.id))
      const newSelectedIds = new Set<string>()

      const nextNodes = current.scene.nodes.map((node: any) => {
        if (!targetIdSet.has(node.id)) return node
        //const baseId = node.id.replace(/^(grp-[a-z0-9]+--)+/, '')
        const baseId = node.id.replace(/^(grp-[a-z0-9-]+--)+/, '')

        const nextId = `${groupPrefix}${baseId}`
        newSelectedIds.add(nextId)
        return { ...node, id: nextId }
      })

      let updatedSvg = current.sourceSvg
      for (const node of targets) {
        const baseId = node.id.replace(/^(grp-[a-z0-9]+--)+/, '')
        const nextId = `${groupPrefix}${baseId}`
        updatedSvg = updatedSvg.replace(`id="${node.id}"`, `id="${nextId}"`)
      }

      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      const shadowOps = nextNodes
        .filter((n: any) => n.shadow && newSelectedIds.has(n.id))
        .map((n: any) => ({
          type: 'update',
          id: n.id,
          changes: { shadow: { ...n.shadow } },
        }))

      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )
      if (shadowOps.length > 0) {
        next = await applyEditorEdits(
          next,
          {
            baseRevision: next.revision,
            actor: 'human',
            operations: shadowOps,
          },
          conversionOptions(),
        )
      }

      await syncExportAndSave(next)
      setSelectedIds(newSelectedIds)
      notify(`${targets.length}個のオブジェクトをグループ化しました`)
    } catch (e: any) {
      notify(e.message || 'グループ化に失敗しました', true)
    } finally {
      setBusy(false)
    }
  }

  // 選択中のグループを解除（Ctrl+Shift+G）
  const ungroupSelected = async () => {
    const current = doc()
    const targets = selectedNodes()
    if (!current || !targets.length || busy()) return

    const groupedTargets = targets.filter((n: any) => getGroupPrefix(n.id))
    if (!groupedTargets.length) return

    setBusy(true)
    try {
      const nextSelectedIds = new Set<string>([...selectedIds()].filter(id => !getGroupPrefix(id)))

      let updatedSvg = current.sourceSvg
      const shadowOps: any[] = []

      for (const node of groupedTargets) {
        //const ungroupedId = node.id.replace(/^grp-[a-z0-9]+--/, '')
        const ungroupedId = node.id.replace(/^grp-[a-z0-9-]+--/, '')

        nextSelectedIds.add(ungroupedId)
        updatedSvg = updatedSvg.replace(`id="${node.id}"`, `id="${ungroupedId}"`)
        if (node.shadow) {
          shadowOps.push({
            type: 'update',
            id: ungroupedId,
            changes: { shadow: { ...node.shadow } },
          })
        }
      }

      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )
      if (shadowOps.length > 0) {
        next = await applyEditorEdits(
          next,
          {
            baseRevision: next.revision,
            actor: 'human',
            operations: shadowOps,
          },
          conversionOptions(),
        )
      }

      await syncExportAndSave(next)
      setSelectedIds(nextSelectedIds)
      notify('グループを解除しました')
    } catch (e: any) {
      notify(e.message || 'グループ解除に失敗しました', true)
    } finally {
      setBusy(false)
    }
  }


  // 新規コネクターを作成して接続情報を登録（既存コネクターとの交差飛び越しも自動適用）
  const addConnector = async (
    style: ConnectorStyle,
    start: ConnectorEndpoint,
    end: ConnectorEndpoint,
  ) => {
    const current = doc()
    if (!current || busy()) return
    setBusy(true)
    try {
      const uid = `conn-${Date.now().toString(36)}`
      const nodeMap = new Map<string, any>(current.scene.nodes.map((n: any) => [n.id, n]))
      const startBox =
        start.nodeId && nodeMap.get(start.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(start.nodeId).commands)
          : null
      const endBox =
        end.nodeId && nodeMap.get(end.nodeId)?.kind === 'path'
          ? computePathBox(nodeMap.get(end.nodeId).commands)
          : null

      const pts = computeConnectorPoints(start, end, style, startBox, endBox)
      const cmds = buildConnectorCommands(pts, 11, {
        style,
        start,
        end,
      })
      const dStr = cmds.map(c => c.join(' ')).join(' ')

      const svgFrag = `<path id="${uid}" d="${dStr}" fill="none" stroke="#2563EB" stroke-opacity="1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
      const updatedSvg = current.sourceSvg.replace(/<\/svg>\s*$/i, `${svgFrag}\n</svg>\n`)

      const candidate = await createEditorDocument(updatedSvg, conversionOptions())
      let next = await replaceEditorDocument(
        current,
        candidate,
        { baseRevision: current.revision },
        conversionOptions(),
      )

      const nextConnMap: Record<string, ConnectorRecord> = {
        ...connectors(),
        [uid]: { id: uid, style, start, end },
      }

      // 飛び越し記法が ON で既存コネクターがある場合は全コネクターの交差ブリッジを再計算
      if (lineJump() && style === 'elbow' && Object.keys(nextConnMap).length > 1) {
        const { ops, updatedConns } = buildAllConnectorOps(next.scene.nodes, nextConnMap, true)
        if (ops.length > 0) {
          next = await applyEditorEdits(
            next,
            {
              baseRevision: next.revision,
              actor: 'human',
              operations: ops,
            },
            conversionOptions(),
          )
        }
        setConnectors(updatedConns)
      } else {
        setConnectors(nextConnMap)
      }

      await syncExportAndSave(next)
      setSelectedIds(new Set([uid]));
      setConnectorMode(null);
      notify('コネクターを接続しました')
    } catch (e: any) {
      notify(e.message || 'コネクターの作成に失敗しました', true)
    } finally {
      setBusy(false)
    }
  }


  // 既存コネクターの始点・終点を更新（繋ぎ直し＋全コネクターの交差飛び越し再計算）
  const updateConnectorEndpoint = async (
    connectorId: string,
    endType: 'start' | 'end',
    endpoint: ConnectorEndpoint,
  ) => {
    const current = doc()
    const rec = connectors()[connectorId]
    if (!current || !rec) return

    const nextStart = endType === 'start' ? endpoint : rec.start
    const nextEnd = endType === 'end' ? endpoint : rec.end

    const nextConnMap: Record<string, ConnectorRecord> = {
      ...connectors(),
      [connectorId]: {
        ...rec,
        start: nextStart,
        end: nextEnd,
      },
    }

    const { ops, updatedConns } = buildAllConnectorOps(current.scene.nodes, nextConnMap)
    setConnectors(updatedConns)

    if (ops.length > 0) {
      await edit(ops)
    }
  }

  return {
    doc,
    svgPreview,
    docName,
    activeExample,
    theme,
    toggleTheme,
    fonts,
    selectedIds,
    selectedNodes,
    nodes,
    busy,
    notice,
    setNotice,
    zoom,
    setZoom,
    canUndo,
    canRedo,
    initialize,
    show_sample,
    edit,
    undo,
    redo,
    importFile,
    loadExample,
    stepExample,
    resetSession,
    addObject,
    addContainer,
    selectSingleMember,
    clipboard,
    copySelected,
    pasteObjects,
    duplicateSelected,
    moveLayerOrder,
    getGroupPrefix,
    groupSelected,
    ungroupSelected,
    connectors,
    connectorMode,
    setConnectorMode,
    nodePortCounts,
    setNodePortCount,
    lineJump,
    toggleLineJump,
    addConnector,
    updateConnectorEndpoint,
    addFontFile,
    exportArtifact,
    selectObject,
    setConnectorArrows,
    setConnectorLabel,
    toggleConnectorManualRoute,
    updateConnectorWaypoints,
    addDiagramIcon,
    toggleConnectorLabelBg,
    d2EditorOpen, setD2EditorOpen, d2Code, setD2Code, renderD2PreviewSvg, applyD2Code,
  }
}

export type EditorStore = ReturnType<typeof createEditorStore>



const rawExampleModules = import.meta.glob(
  ['../../examples/**/*.svg', '../../examples/**/*.d2'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
) as Record<string, string>

export interface ExampleItem {
  id: string
  folder: string
  label: string
  source: string
}

// examples/ 直下の第1階層フォルダ名と、それ以降のファイルパスを動的に分離
const parseTopFolderAndLabel = (shortPath: string) => {
  const slashIdx = shortPath.indexOf('/')
  if (slashIdx === -1) {
    return { folder: 'root', label: shortPath }
  }
  return {
    folder: shortPath.slice(0, slashIdx),
    label: shortPath.slice(slashIdx + 1),
  }
}

export const EXAMPLE_LIST: ExampleItem[] = Object.entries(rawExampleModules)
  .map(([path, source]) => {
    const shortPath = path.replace(/^.*\/examples\//, '')
    const { folder, label } = parseTopFolderAndLabel(shortPath)
    return {
      id: shortPath,
      folder,
      label,
      source,
    }
  })
  .sort((a, b) => a.id.localeCompare(b.id))
// examples/ 直下の第1階層フォルダ一覧・件数を自動集計（フォルダの追加・削除・名前変更に自動追従）
export const EXAMPLE_FOLDERS: { folder: string; count: number }[] = (() => {
  const countMap = new Map<string, number>()
  for (const item of EXAMPLE_LIST) {
    countMap.set(item.folder, (countMap.get(item.folder) ?? 0) + 1)
  }
  return [...countMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([folder, count]) => ({ folder, count }))
})()

