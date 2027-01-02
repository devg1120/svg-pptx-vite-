import { Show, For, createSignal, createEffect, createMemo, onCleanup } from 'solid-js'
import type { EditorStore } from '../state/editorStore'

const QUICK_SNIPPETS: { label: string; code: string }[] = [
  {
    label: '+ コンテナ',
    code: `\nvpc: New Container {\n  a: Service A {\n    icon: server\n  }\n  b: Database {\n    shape: cylinder\n  }\n  a -> b: Query\n}\n`,
  },
  {
    label: '+ 構成図アイコン',
    code: `\nworker: Worker {\n  icon: microservice\n}\n`,
  },
  {
    label: '+ 曲線コネクタ',
    code: `\na -> b: Async {\n  style.curved: true\n}\n`,
  },
]

const D2_TEMPLATES: { id: string; label: string; code: string }[] = [
  {
    id: 'aws-vpc',
    label: 'AWS クラウド構成図（VPC & サブネット）',
    code: `direction: right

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
waf -> aws.alb: Filtered`,
  },
  {
    id: 'microservices',
    label: 'マイクロサービス ＆ イベント駆動基盤',
    code: `direction: right

mobile: Mobile App {
  icon: mobile
}

gw: API Gateway {
  icon: api-gateway
}

core: Core Services {
  order: Order Service {
    icon: container
  }
  cache: Redis Cache {
    icon: cache
  }
  queue: Event Broker {
    icon: queue
  }
  notify: Notification Worker {
    icon: microservice
  }

  order <-> cache: Read / Write
  order -> queue: Publish Event
  queue -> notify: Subscribe {
    style.curved: true
  }
}

s3: Audit Archive {
  icon: storage
}

mobile -> gw: REST API
gw -> core.order: Route
core.notify -> s3: Store Log`,
  },
  {
    id: 'approval-flow',
    label: '業務承認フローチャート（条件分岐）',
    code: `direction: right

applicant: 申請者 {
  icon: user
}

draft: 申請書作成 {
  shape: round
}

check: 金額 10万円以上? {
  shape: diamond
}

manager: 部門長承認 {
  shape: round
  style.fill: "#FEF3C7"
  style.stroke: "#D97706"
}

auto: 自動承認 {
  shape: round
  style.fill: "#DCFCE7"
  style.stroke: "#16A34A"
}

done: 決済完了 {
  shape: circle
}

applicant -> draft: 起票
draft -> check: 提出
check -> manager: Yes
check -> auto: No
manager -> done: 承認済
auto -> done: 完了`,
  },
  {
    id: 'data-pipeline',
    label: 'AI / RAG データパイプライン構成',
    code: `direction: right

docs: 社内ドキュメント {
  icon: storage
}

etl: Ingestion Pipeline {
  style.stroke-dash: 4
  parser: Document Parser {
    icon: microservice
  }
  embed: Embedding Model {
    icon: ai-llm
  }
  parser -> embed: Chunks
}

vectordb: Vector Database {
  icon: database
}

chat: AI Chat UI {
  icon: browser
}

docs -> etl.parser: Batch Load
etl.embed -> vectordb: Upsert Vectors
chat <-> vectordb: Similarity Search {
  style.curved: false
}`,
  },
  {
    id: 'k8s-cluster',
    label: 'Kubernetes クラスター ＆ 監視基盤',
    code: `direction: right

ingress: Ingress Controller {
  icon: load-balancer
}

k8s: EKS Production Cluster {
  ns_app: App Namespace {
    style.stroke-dash: 4
    pod_web: Frontend Pod {
      icon: container
    }
    pod_api: Backend Pod {
      icon: container
    }
    pod_web -> pod_api: Internal HTTP
  }

  ns_ops: Observability {
    style.stroke-dash: 4
    metrics: Metrics Collector {
      icon: server
    }
  }

  ns_app.pod_api -> ns_ops.metrics: Scrape {
    style.curved: true
  }
}

rds: Managed Aurora {
  icon: database
}

ingress -> k8s.ns_app.pod_web: TLS
k8s.ns_app.pod_api -> rds: Connection Pool`,
  },
  {
    id: 'multi-region-dr',
    label: 'マルチリージョン 災害復旧 (DR) 構成',
    code: `direction: right

dns: Global DNS / CDN {
  icon: network
}

primary: Primary Region (Tokyo) {
  p_app: Active Server {
    icon: server
  }
  p_db: Primary DB {
    icon: database
  }
  p_app -> p_db: Read / Write
}

secondary: Standby Region (Osaka) {
  style.stroke-dash: 4
  s_app: Warm Standby {
    icon: server
  }
  s_db: Replica DB {
    icon: database
  }
  s_app -> s_db: Read Only
}

dns -> primary.p_app: Normal Traffic
dns -> secondary.s_app: Failover {
  style.curved: false
}
primary.p_db -> secondary.s_db: Async Replication`,
  },
  {
    id: 'cicd-pipeline',
    label: 'CI/CD 自動デプロイパイプライン',
    code: `direction: right

dev: Developer {
  icon: user
}

repo: Git Repository {
  icon: cloud
}

ci: CI / Build Pipeline {
  test: Unit & Lint Test {
    shape: hexagon
  }
  build: Image Builder {
    icon: container
  }
  scan: Security Scan {
    icon: firewall
  }
  test -> build: Pass
  build -> scan: Verify
}

registry: Container Registry {
  icon: storage
}

prod: Production Server {
  icon: server
}

dev -> repo: Git Push
repo -> ci.test: Webhook
ci.scan -> registry: Push Image
registry -> prod: Rolling Deploy`,
  },
]

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function highlightD2Code(source: string): string {
  const lines = source.split('\n')
  return lines
    .map(rawLine => {
      let codePart = rawLine
      let commentPart = ''
      let inQuote: string | null = null
      for (let i = 0; i < rawLine.length; i++) {
        const ch = rawLine[i]
        if ((ch === '"' || ch === "'") && rawLine[i - 1] !== '\\') {
          inQuote = inQuote === ch ? null : ch
        }
        if (ch === '#' && !inQuote) {
          codePart = rawLine.slice(0, i)
          commentPart = rawLine.slice(i)
          break
        }
      }

      const tokenRegex =
        /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b(?:direction|shape|icon|label|style\.fill|style\.stroke-dash|style\.stroke|style\.curved|style\.straight)\b)|(<->|->|<-|--)|([{}])|(:)/g

      let out = ''
      let lastIdx = 0
      let match: RegExpExecArray | null

      while ((match = tokenRegex.exec(codePart)) !== null) {
        if (match.index > lastIdx) {
          out += escapeHtml(codePart.slice(lastIdx, match.index))
        }
        const [full, strTok, kwTok, arrowTok, braceTok, colonTok] = match
        if (strTok) {
          out += `<span class="d2-tok-string">${escapeHtml(strTok)}</span>`
        } else if (kwTok) {
          out += `<span class="d2-tok-keyword">${escapeHtml(kwTok)}</span>`
        } else if (arrowTok) {
          out += `<span class="d2-tok-arrow">${escapeHtml(arrowTok)}</span>`
        } else if (braceTok) {
          out += `<span class="d2-tok-brace">${escapeHtml(braceTok)}</span>`
        } else if (colonTok) {
          out += `<span class="d2-tok-colon">:</span>`
        } else {
          out += escapeHtml(full)
        }
        lastIdx = tokenRegex.lastIndex
      }

      if (lastIdx < codePart.length) {
        out += escapeHtml(codePart.slice(lastIdx))
      }
      if (commentPart) {
        out += `<span class="d2-tok-comment">${escapeHtml(commentPart)}</span>`
      }
      return out
    })
    .join('\n')
}
export default function D2EditorModal(props: { store: EditorStore }) {
  let textareaRef!: HTMLTextAreaElement
  let highlightPreRef!: HTMLPreElement
  let gutterRef!: HTMLDivElement
  let modalBodyRef!: HTMLDivElement
  let previewPaneRef!: HTMLDivElement
  let previewCanvasRef: HTMLDivElement | undefined

  const [draftCode, setDraftCode] = createSignal('')
  const [selectedTemplateId, setSelectedTemplateId] = createSignal('')
  const [previewSvg, setPreviewSvg] = createSignal('')
  const [parseError, setParseError] = createSignal<string | null>(null)
  const [previewZoom, setPreviewZoom] = createSignal<number>(1)
  const [isFullscreen, setIsFullscreen] = createSignal<boolean>(false)
  const [leftPaneRatio, setLeftPaneRatio] = createSignal<number>(40)
  const [isPanning, setIsPanning] = createSignal<boolean>(false)

  const highlightedHtml = createMemo(() => {
    const code = draftCode()
    const suffix = code.endsWith('\n') ? ' ' : ''
    return highlightD2Code(code) + suffix
  })

  const lineCount = createMemo(() => Math.max(1, draftCode().split('\n').length))

  const applySvgZoom = (zoom: number) => {
    if (!previewCanvasRef) return
    const svgEl = previewCanvasRef.querySelector('svg')
    if (!svgEl) return
    const origW = Number(svgEl.getAttribute('width')) || 960
    const origH = Number(svgEl.getAttribute('height')) || 540
    svgEl.style.width = `${Math.round(origW * zoom)}px`
    svgEl.style.height = `${Math.round(origH * zoom)}px`
    svgEl.style.maxWidth = 'none'
  }

  const computePreviewResult = (code: string) => {
    try {
      const svg = props.store.renderD2PreviewSvg(code)
      return { svg, error: null as string | null }
    } catch (e: any) {
      return { svg: '', error: e.message || 'D2コードの解析に失敗しました' }
    }
  }

  const updatePreview = (code: string) => {
    const res = computePreviewResult(code)
    if (res.error) {
      setParseError(res.error)
    } else {
      setPreviewSvg(res.svg)
      setParseError(null)
      requestAnimationFrame(() => applySvgZoom(previewZoom()))
    }
  }

  createEffect(
    () => {
      const isOpen = props.store.d2EditorOpen()
      if (!isOpen) return null
      const initial = props.store.d2Code()
      const preview = computePreviewResult(initial)
      return { initial, preview }
    },
    data => {
      if (!data) return
      setDraftCode(data.initial)
      setSelectedTemplateId('')
      setPreviewZoom(1)
      setIsFullscreen(false)
      if (data.preview.error) {
        setParseError(data.preview.error)
      } else {
        setPreviewSvg(data.preview.svg)
        setParseError(null)
        requestAnimationFrame(() => applySvgZoom(1))
      }
      setTimeout(() => textareaRef?.focus(), 0)
    },
  )

  const syncEditorScroll = () => {
    if (!textareaRef) return
    if (highlightPreRef) {
      highlightPreRef.scrollTop = textareaRef.scrollTop
      highlightPreRef.scrollLeft = textareaRef.scrollLeft
    }
    if (gutterRef) {
      gutterRef.scrollTop = textareaRef.scrollTop
    }
  }

  let timer: number | undefined
  onCleanup(() => window.clearTimeout(timer))

  const handleInput = (val: string) => {
    setDraftCode(val)
    syncEditorScroll()
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      updatePreview(val)
    }, 220)
  }

  const handleSelectTemplate = (templateId: string) => {
    const tpl = D2_TEMPLATES.find(t => t.id === templateId)
    if (!tpl) return
    setSelectedTemplateId(templateId)
    setDraftCode(tpl.code)
    if (textareaRef) {
      textareaRef.scrollTop = 0
      textareaRef.scrollLeft = 0
    }
    syncEditorScroll()
    updatePreview(tpl.code)
  }

  // 左右パネルのスプリットリサイズドラッグ
  const handleSplitterPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !modalBodyRef) return
    e.preventDefault()
    const splitter = e.currentTarget as HTMLElement
    splitter.setPointerCapture(e.pointerId)

    const onMove = (ev: PointerEvent) => {
      const rect = modalBodyRef.getBoundingClientRect()
      if (rect.width <= 0) return
      const rawPct = ((ev.clientX - rect.left) / rect.width) * 100
      const clamped = Math.max(20, Math.min(80, Number(rawPct.toFixed(1))))
      setLeftPaneRatio(clamped)
    }

    const onUp = (ev: PointerEvent) => {
      if (splitter.hasPointerCapture(ev.pointerId)) {
        splitter.releasePointerCapture(ev.pointerId)
      }
      splitter.removeEventListener('pointermove', onMove)
      splitter.removeEventListener('pointerup', onUp)
    }

    splitter.addEventListener('pointermove', onMove)
    splitter.addEventListener('pointerup', onUp)
  }

  // 右ペイン（LIVE PREVIEW）のマウスドラッグスクロール（パン移動）
  const handlePreviewPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !previewPaneRef) return
    const target = e.target as HTMLElement
    if (target.closest('button')) return

    e.preventDefault()
    previewPaneRef.setPointerCapture(e.pointerId)
    setIsPanning(true)

    const startX = e.clientX
    const startY = e.clientY
    const startScrollLeft = previewPaneRef.scrollLeft
    const startScrollTop = previewPaneRef.scrollTop

    const onMove = (ev: PointerEvent) => {
      previewPaneRef.scrollLeft = startScrollLeft - (ev.clientX - startX)
      previewPaneRef.scrollTop = startScrollTop - (ev.clientY - startY)
    }

    const onUp = (ev: PointerEvent) => {
      setIsPanning(false)
      if (previewPaneRef.hasPointerCapture(ev.pointerId)) {
        previewPaneRef.releasePointerCapture(ev.pointerId)
      }
      previewPaneRef.removeEventListener('pointermove', onMove)
      previewPaneRef.removeEventListener('pointerup', onUp)
    }

    previewPaneRef.addEventListener('pointermove', onMove)
    previewPaneRef.addEventListener('pointerup', onUp)
  }

  const handlePreviewWheel = (e: WheelEvent) => {
    if (parseError()) return
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
    const next = Math.max(0.25, Math.min(3, Number((previewZoom() * factor).toFixed(2))))
    setPreviewZoom(next)
    applySvgZoom(next)
  }

  const resetPreviewZoom = () => {
    setPreviewZoom(1)
    applySvgZoom(1)
  }

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (isFullscreen()) {
        setIsFullscreen(false)
      } else {
        props.store.setD2EditorOpen(false)
      }
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      handleApply()
      return
    }
    if (e.key === 'Tab' && textareaRef) {
      e.preventDefault()
      const start = textareaRef.selectionStart
      const end = textareaRef.selectionEnd
      const cur = draftCode()
      const next = cur.slice(0, start) + '  ' + cur.slice(end)
      setDraftCode(next)
      handleInput(next)
      requestAnimationFrame(() => {
        textareaRef.selectionStart = textareaRef.selectionEnd = start + 2
        syncEditorScroll()
      })
    }
  }

  const insertSnippet = (snippet: string) => {
    if (!textareaRef) return
    const pos = textareaRef.selectionStart ?? draftCode().length
    const cur = draftCode()
    const next = cur.slice(0, pos) + snippet + cur.slice(pos)
    setDraftCode(next)
    handleInput(next)
    textareaRef.focus()
  }

  const handleDownloadD2 = () => {
    const blob = new Blob([draftCode()], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'diagram.d2'
    document.body.append(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  const handleApply = async () => {
    const ok = await props.store.applyD2Code(draftCode())
    if (ok) {
      props.store.setD2EditorOpen(false)
    }
  }
  return (
    <Show when={props.store.d2EditorOpen()}>
      <div
        class={`modal-backdrop${isFullscreen() ? ' is-fullscreen' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="d2-modal-title"
        onClick={e => {
          if (e.target === e.currentTarget) props.store.setD2EditorOpen(false)
        }}
      >
        <div class={`d2-modal${isFullscreen() ? ' is-fullscreen' : ''}`}>
          <header class="d2-modal-header">
            <div class="d2-modal-title-group">
              <strong id="d2-modal-title">D2 ライクコード エディタ</strong>
              <span>コードを入力すると右側にライブプレビューが表示されます（Ctrl+Enter で適用）</span>
            </div>
            <div style={{ display: 'inline-flex', 'align-items': 'center', gap: '6px' }}>
              <button
                type="button"
                class="button button-outline"
                style={{ height: '28px', padding: '0 10px', 'font-size': '11px' }}
                title={isFullscreen() ? '元のサイズに戻す' : 'モーダルを全画面表示'}
                onClick={() => setIsFullscreen(prev => !prev)}
              >
                {isFullscreen() ? '✕ 元に戻す' : '⛶ 全画面'}
              </button>
              <button
                type="button"
                class="icon-button"
                aria-label="閉じる"
                onClick={() => props.store.setD2EditorOpen(false)}
              >
                ×
              </button>
            </div>
          </header>

          <div class="d2-modal-toolbar">
            <div class="d2-snippet-group">
              <select
                class="header-sample-select"
                aria-label="D2サンプルテンプレートを選択"
                style={{ height: '26px', 'line-height': '26px', 'font-size': '10px', 'min-width': '220px' }}
                value={selectedTemplateId()}
                onChange={e => {
                  const id = e.currentTarget.value
                  if (id) handleSelectTemplate(id)
                }}
              >
                <option value="" disabled>
                  テンプレート読込 ({D2_TEMPLATES.length}種)…
                </option>
                <For each={D2_TEMPLATES}>
                  {tpl => <option value={tpl.id}>{tpl.label}</option>}
                </For>
              </select>

              <span class="toolbar-divider" />

              {QUICK_SNIPPETS.map(s => (
                <button
                  type="button"
                  class="button button-outline"
                  style={{ height: '26px', padding: '0 8px', 'font-size': '10px' }}
                  onClick={() => insertSnippet(s.code)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              class="button button-outline"
              style={{ height: '26px', padding: '0 10px', 'font-size': '10px' }}
              onClick={handleDownloadD2}
            >
              .d2 ファイルを保存
            </button>
          </div>

          <div
            ref={modalBodyRef}
            class="d2-modal-body d2-modal-body-split"
            style={{
              'grid-template-columns': `${leftPaneRatio()}% 6px minmax(0, 1fr)`,
            }}
          >
            <div class="d2-editor-pane">
              <div class="d2-code-editor-wrap">
                <div ref={gutterRef} class="d2-line-gutter" aria-hidden="true">
                  <For each={Array.from({ length: lineCount() }, (_, i) => i + 1)}>
                    {num => <div>{num}</div>}
                  </For>
                </div>
                <div class="d2-code-layers">
                  <pre
                    ref={highlightPreRef}
                    class="d2-code-highlight"
                    aria-hidden="true"
                    innerHTML={highlightedHtml()}
                  />
                  <textarea
                    ref={textareaRef}
                    class="d2-code-textarea d2-code-textarea-overlay"
                    spellcheck={false}
                    wrap="off"
                    placeholder="direction: right&#10;a: Client -> b: Server"
                    value={draftCode()}
                    onInput={e => handleInput(e.currentTarget.value)}
                    onScroll={syncEditorScroll}
                    onKeyDown={handleKeyDown}
                  />
                </div>
              </div>
            </div>

            <div
              class="d2-split-resizer"
              role="separator"
              aria-orientation="vertical"
              title="ドラッグで左右パネル幅を調整（ダブルクリックでリセット）"
              onPointerDown={handleSplitterPointerDown}
              onDblClick={() => setLeftPaneRatio(40)}
            />

            <div
              ref={previewPaneRef}
              class={`d2-preview-pane${isPanning() ? ' is-panning' : ''}`}
              onWheel={handlePreviewWheel}
              onPointerDown={handlePreviewPointerDown}
            >
	    {/*
              <div class="d2-preview-caption">
                LIVE PREVIEW（ドラッグで移動 / ホイールでズーム：{Math.round(previewZoom() * 100)}%）
                <Show when={previewZoom() !== 1}>
                  <button
                    type="button"
                    class="d2-zoom-reset-link"
                    onClick={resetPreviewZoom}
                  >
                    100%に戻す
                  </button>
                </Show>
              </div>
	      */}
              <Show
                when={!parseError()}
                fallback={<div class="d2-preview-error">{parseError()}</div>}
              >
                <div
                  ref={previewCanvasRef}
                  class="d2-preview-canvas"
                  innerHTML={previewSvg()}
                />
              </Show>
            </div>
          </div>

          <footer class="d2-modal-footer">
            <button
              type="button"
              class="button button-outline"
              onClick={() => props.store.setD2EditorOpen(false)}
            >
              キャンセル
            </button>
            <button
              type="button"
              class="button button-primary"
              disabled={props.store.busy() || Boolean(parseError()) || !draftCode().trim()}
              onClick={handleApply}
            >
              キャンバスへ反映して閉じる
            </button>
          </footer>
        </div>
      </div>
    </Show>
  )
}
