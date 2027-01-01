import { Show, createSignal, createEffect, onCleanup } from 'solid-js'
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

export default function D2EditorModal(props: { store: EditorStore }) {
  let textareaRef!: HTMLTextAreaElement
  let previewCanvasRef: HTMLDivElement | undefined

  const [draftCode, setDraftCode] = createSignal('')
  const [previewSvg, setPreviewSvg] = createSignal('')
  const [parseError, setParseError] = createSignal<string | null>(null)
  const [previewZoom, setPreviewZoom] = createSignal<number>(1)
  const [isFullscreen, setIsFullscreen] = createSignal<boolean>(false)

  // 生成されたSVGの元サイズを取得してズーム倍率を適用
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

/*
  const updatePreview = (code: string) => {
    try {
      const svg = props.store.renderD2PreviewSvg(code)
      setPreviewSvg(svg)
      setParseError(null)
      requestAnimationFrame(() => applySvgZoom(previewZoom()))
    } catch (e: any) {
      setParseError(e.message || 'D2コードの解析に失敗しました')
    }
  }

  // モーダルが開かれたタイミングで初期化（tracking scope内で d2Code と fonts を参照）
  createEffect(
    () => ({
      isOpen: props.store.d2EditorOpen(),
      initialCode: props.store.d2Code(),
      fonts: props.store.fonts(),
    }),
    ({ isOpen, initialCode }) => {
      if (isOpen) {
        setDraftCode(initialCode)
        setPreviewZoom(1)
        setIsFullscreen(false)
        updatePreview(initialCode)
        setTimeout(() => textareaRef?.focus(), 0)
      }
    },
  )
*/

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

  // モーダルが開かれたタイミングで初期化（tracking scope内でSVG生成まで完了させる）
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

  // 入力変更時にデバウンス付きでライブプレビューを更新
  let timer: number | undefined
  onCleanup(() => window.clearTimeout(timer))

  const handleInput = (val: string) => {
    setDraftCode(val)
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      updatePreview(val)
    }, 220)
  }

  // マウスホイールによる LIVE PREVIEW の Zoom IN / OUT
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

  // Tab キーで2スペースインデント挿入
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

          <div class="d2-modal-body">
            <div class="d2-editor-pane">
              <textarea
                ref={textareaRef}
                class="d2-code-textarea"
                spellcheck={false}
                placeholder="direction: right&#10;a: Client -> b: Server"
                value={draftCode()}
                onInput={e => handleInput(e.currentTarget.value)}
                onKeyDown={handleKeyDown}
              />
            </div>

            <div class="d2-preview-pane" onWheel={handlePreviewWheel}>
              <div class="d2-preview-caption">
                LIVE PREVIEW（ホイールでズーム：{Math.round(previewZoom() * 100)}%）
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
