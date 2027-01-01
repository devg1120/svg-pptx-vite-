
import { For, Show, createSignal, createMemo, createEffect } from 'solid-js'
import {
  EXAMPLE_LIST,
  EXAMPLE_FOLDERS,
  type AddShapeKind,
  type EditorStore,
} from '../state/editorStore'

import { CONTAINER_PRESETS } from '../core/containerPresets'
import {
  DIAGRAM_ICONS,
  buildDiagramIconNodeSvg,
  type DiagramIconKind,
} from '../core/diagramIcons'

export default function Toolbar(props: { store: EditorStore }) {
  let svgInput!: HTMLInputElement
  let fontInput!: HTMLInputElement
  let exportDetails!: HTMLDetailsElement
  let containerDetails!: HTMLDetailsElement
  let iconPaletteDetails!: HTMLDetailsElement

  const [selectedFolder, setSelectedFolder] = createSignal<string>(
    EXAMPLE_FOLDERS[0]?.folder ?? '',
  )

  // 外部（▲▼キー等）からサンプルが切り替わった場合もフォルダ選択を自動同期
  createEffect(
    () => props.store.activeExample(),
    activeId => {
      if (!activeId) return
      const found = EXAMPLE_LIST.find(ex => ex.id === activeId)
      if (found && found.folder !== selectedFolder()) {
        setSelectedFolder(found.folder)
      }
    },
  )

  const filteredExamples = createMemo(() =>
    EXAMPLE_LIST.filter(ex => ex.folder === selectedFolder()),
  )

  const dimensions = () => {
    const scene = props.store.doc()?.scene
    return scene ? `${Math.round(scene.width)} × ${Math.round(scene.height)}` : ''
  }

  return (
    <>
      {/* 上段：ブランド・ドキュメント名・入出力アクション */}
      <header class="app-header">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <div>
            <strong>SVG</strong> PPTX
            <span class="brand-tag">LOCAL SPA STUDIO</span>
          </div>
        </div>

        <div class="file-identity">
          <span class="document-name" title={props.store.docName()}>
            {props.store.docName()}
          </span>
          <div class="document-meta">
            <Show when={props.store.doc()}>{d => <span>revision {d().revision}</span>}</Show>
            <span class="meta-dot">·</span>
            <span>ブラウザ内自動保存</span>
          </div>
        </div>



        <div class="sample-nav-group">
          <select
            id="sample-folder-select"
            class="header-sample-select"
            aria-label="サンプルフォルダを選択"
            style={{ 'min-width': '110px', 'max-width': '145px', 'border-right': '0' }}
            disabled={props.store.busy() || EXAMPLE_FOLDERS.length === 0}
            value={selectedFolder()}
            onChange={e => {
              const folder = e.currentTarget.value
              setSelectedFolder(folder)
              const firstInFolder = EXAMPLE_LIST.find(ex => ex.folder === folder)
              if (firstInFolder) {
                props.store.loadExample(firstInFolder.id)
              }
            }}
          >
            <For each={EXAMPLE_FOLDERS}>
              {f => (
                <option value={f.folder}>
                  {f.folder} ({f.count})
                </option>
              )}
            </For>
          </select>

          <select
            id="sample-select"
            class="header-sample-select"
            aria-label="サンプル図解を選択"
            style={{ 'border-radius': '0' }}
            disabled={props.store.busy() || filteredExamples().length === 0}
            value={
              filteredExamples().some(ex => ex.id === props.store.activeExample())
                ? (props.store.activeExample() ?? '')
                : ''
            }
            onChange={e => {
              const id = e.currentTarget.value
              if (id) props.store.loadExample(id)
            }}
          >
            <option value="" disabled>
              サンプルを選択 ({filteredExamples().length}件)…
            </option>
            <For each={filteredExamples()}>
              {item => <option value={item.id}>{item.label}</option>}
            </For>
          </select>

          <button
            type="button"
            class="button button-outline sample-step-button"
            title="前のサンプル"
            aria-label="前のサンプル"
            disabled={props.store.busy() || filteredExamples().length === 0}
            onClick={() => props.store.stepExample(-1, selectedFolder())}
          >
            ▲
          </button>
          <button
            type="button"
            class="button button-outline sample-step-button"
            title="次のサンプル"
            aria-label="次のサンプル"
            disabled={props.store.busy() || filteredExamples().length === 0}
            onClick={() => props.store.stepExample(1, selectedFolder())}
          >
            ▼
          </button>
        </div>


        <div class="file-actions">
          <button
            type="button"
            class="button button-outline theme-toggle-button"
            title={
              props.store.theme() === 'dark' ? 'ライトモードに切り替え' : 'ダークモードに切り替え'
            }
            aria-label={
              props.store.theme() === 'dark' ? 'ライトモードに切り替え' : 'ダークモードに切り替え'
            }
            onClick={props.store.toggleTheme}
          >
            {props.store.theme() === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>

          <button
            type="button"
            class="button button-outline"
            disabled={props.store.busy()}
            onClick={() => svgInput.click()}
          >
            SVG / Project 開く
          </button>

          <button
            type="button"
            class="button button-outline"
            title="保存済みセッションを消去して初期スライドに戻す"
            disabled={props.store.busy()}
            onClick={() => {
              if (
                window.confirm(
                  '現在の作業内容と保存済みセッションをリセットして初期スライドに戻しますか？',
                )
              ) {
                props.store.resetSession()
              }
            }}
          >
            リセット
          </button>

          <button
            type="button"
            class="button button-outline"
            title="保存済みセッションを消去して初期スライドに戻す"
            disabled={props.store.busy()}
            onClick={() => {
              if (
                window.confirm(
                  '現在の作業内容と保存済みセッションをリセットして初期スライドに戻しますか？',
                )
              ) {
                props.store.show_sample()
              }
            }}
          >
            サンプル
          </button>

          <button
            type="button"
            class="button button-outline"
            disabled={props.store.busy()}
            onClick={() => fontInput.click()}
          >
            フォント追加 ({props.store.fonts().length})
          </button>

          <details ref={exportDetails} class="export-menu">
            <summary class="button button-outline">エクスポート ▾</summary>
            <div class="dropdown">
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false
                  props.store.exportArtifact('pptx')
                }}
              >
                <strong>PowerPoint (.pptx)</strong>
                <span>編集可能なネイティブ図形・テキストとして出力</span>
              </button>
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false
                  props.store.exportArtifact('svg')
                }}
              >
                <strong>正規化 SVG (.svg)</strong>
                <span>現在の編集状態を反映したSVGを保存</span>
              </button>
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false
                  props.store.exportArtifact('json')
                }}
              >
                <strong>プロジェクト保存 (.json)</strong>
                <span>編集履歴を含むプロジェクトデータ</span>
              </button>
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false
                  props.store.exportArtifact('zip')
                }}
              >
                <strong>一式まとめて ZIP (.zip)</strong>
                <span>PPTX・SVG・プロジェクト・検証レポート一式</span>
              </button>
            </div>
          </details>

          <input
            ref={svgInput}
            type="file"
            accept=".svg,.json, .d2, .txt"
            hidden
            onChange={e => {
              const file = e.currentTarget.files?.[0]
              if (file) props.store.importFile(file)
              e.currentTarget.value = ''
            }}
          />
          <input
            ref={fontInput}
            type="file"
            accept=".ttf,.otf"
            hidden
            onChange={e => {
              const file = e.currentTarget.files?.[0]
              if (file) props.store.addFontFile(file)
              e.currentTarget.value = ''
            }}
          />
        </div>
      </header>
      {/* 下段：編集操作（Undo/Redo）・スライド寸法・ズーム倍率 */}
      <div class="editor-toolbar">
        <div class="toolbar-group">
          <span class="toolbar-title">編集</span>
          <span class="page-badge">SLIDE 1</span>
          <span class="toolbar-divider" />
          <button
            type="button"
            class="icon-button"
            title="元に戻す (Ctrl+Z)"
            aria-label="元に戻す"
            disabled={props.store.busy() || !props.store.canUndo()}
            onClick={props.store.undo}
          >
            ↶
          </button>
          <button
            type="button"
            class="icon-button"
            title="やり直す (Ctrl+Y)"
            aria-label="やり直す"
            disabled={props.store.busy() || !props.store.canRedo()}
            onClick={props.store.redo}
          >
            ↷
          </button>

          <span class="toolbar-divider" />
          <div class="shape-icon-group" role="group" aria-label="図形とテキストを追加">
            {(
              [
                {
                  kind: 'text',
                  title: 'テキストを追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M3 4h10M8 4v9M5.5 13h5"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'rect',
                  title: '矩形を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <rect
                        x="2.5"
                        y="3.5"
                        width="11"
                        height="9"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'round-rect',
                  title: '角丸ボックスを追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <rect
                        x="2.5"
                        y="3.5"
                        width="11"
                        height="9"
                        rx="2.5"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'circle',
                  title: '円を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <circle
                        cx="8"
                        cy="8"
                        r="5"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'diamond',
                  title: 'ひし形（分岐）を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <polygon
                        points="8,2.2 13.8,8 8,13.8 2.2,8"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'callout',
                  title: '吹き出しを追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M2.5 3h11v7.5H8.5L6 13v-2.5H2.5Z"
                        stroke="currentColor"
                        stroke-width="1.4"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'line',
                  title: '直線を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <line
                        x1="2.5"
                        y1="13.5"
                        x2="13.5"
                        y2="2.5"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'arrow',
                  title: '矢印を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M2.5 8h10.5M9.5 4.5L13.2 8l-3.7 3.5"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'double-arrow',
                  title: '双方向矢印を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M3 8h10M5.8 5L2.8 8l3 3M10.2 5l3 3-3 3"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'dashed-arrow',
                  title: '破線矢印を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M2.5 8h2M6.5 8h2M10.5 8h2.5M9.8 4.8L13.2 8l-3.4 3.2"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'ellipse',
                  title: '楕円を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <ellipse
                        cx="8"
                        cy="8"
                        rx="6"
                        ry="4"
                        stroke="currentColor"
                        stroke-width="1.5"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'triangle',
                  title: '三角形を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <polygon
                        points="8,2.5 14,13 2,13"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'parallelogram',
                  title: '平行四辺形を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <polygon
                        points="4.5,3.5 14,3.5 11.5,12.5 2,12.5"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'hexagon',
                  title: '六角形を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <polygon
                        points="5,2.5 11,2.5 14,8 11,13.5 5,13.5 2,8"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'cylinder',
                  title: '円柱（データベース）を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <ellipse
                        cx="8"
                        cy="4"
                        rx="4.8"
                        ry="1.8"
                        stroke="currentColor"
                        stroke-width="1.4"
                        fill="none"
                      />
                      <path
                        d="M3.2 4v8c0 1 2.1 1.8 4.8 1.8s4.8-.8 4.8-1.8V4"
                        stroke="currentColor"
                        stroke-width="1.4"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'star',
                  title: '星形を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <polygon
                        points="8,2 9.8,5.8 14,6.3 10.9,9.2 11.7,13.4 8,11.4 4.3,13.4 5.1,9.2 2,6.3 6.2,5.8"
                        stroke="currentColor"
                        stroke-width="1.3"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'brace',
                  title: 'ブレース括弧を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M6.5 2.5C8 2.5 8 3.8 8 5.2v1.6C8 7.6 8.8 8 9.8 8 8.8 8 8 8.4 8 9.2v1.6c0 1.4 0 2.7-1.5 2.7"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
                {
                  kind: 'elbow-arrow',
                  title: 'カギ線矢印を追加',
                  svg: (
                    <svg viewBox="0 0 16 16" width="14" height="14">
                      <path
                        d="M2.5 4.5H8v7h5.2M10.5 9l3 2.5-3 2.5"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        fill="none"
                      />
                    </svg>
                  ),
                },
              ] as { kind: AddShapeKind; title: string; svg: any }[]
            ).map(item => (
              <button
                type="button"
                class="button button-outline shape-icon-button"
                title={item.title}
                aria-label={item.title}
                disabled={props.store.busy() || !props.store.doc()}
                onClick={() => props.store.addObject(item.kind)}
              >
                {item.svg}
              </button>
            ))}
          </div>
        </div>

        {/* 既存の図形・テキスト追加ボタングループ（</div> の直後に以下を追記） */}
        <span class="toolbar-divider" />
        <div class="shape-icon-group" role="group" aria-label="コネクター接続">
          <button
            type="button"
            class={`button button-outline shape-icon-button${
              props.store.connectorMode() === 'straight' ? ' is-active' : ''
            }`}
            title="直線コネクター接続（図形の接続点間をドラッグ）"
            aria-pressed={props.store.connectorMode() === 'straight'}
            disabled={props.store.busy() || !props.store.doc()}
            onClick={() =>
              props.store.setConnectorMode(prev => (prev === 'straight' ? null : 'straight'))
            }
          >
            <svg viewBox="0 0 16 16" width="14" height="14">
              <circle cx="3" cy="13" r="1.8" fill="currentColor" />
              <path
                d="M4.2 11.8L12.5 3.5M9 3.5h3.5V7"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
              />
            </svg>
          </button>

          <button
            type="button"
            class={`button button-outline shape-icon-button${
              props.store.connectorMode() === 'elbow' ? ' is-active' : ''
            }`}
            title="カギ線コネクター接続（直角折れ線で図形を接続）"
            aria-pressed={props.store.connectorMode() === 'elbow'}
            disabled={props.store.busy() || !props.store.doc()}
            onClick={() =>
              props.store.setConnectorMode(prev => (prev === 'elbow' ? null : 'elbow'))
            }
          >
            <svg viewBox="0 0 16 16" width="14" height="14">
              <circle cx="2.8" cy="4.5" r="1.8" fill="currentColor" />
              <path
                d="M4.5 4.5H8v7h5.2M10.5 9l3 2.5-3 2.5"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
              />
            </svg>
          </button>

       <button
         type="button"
         class={`button button-outline shape-icon-button${
           props.store.connectorMode() === 'curved' ? ' is-active' : ''
         }`}
         title="曲線コネクター接続（滑らかなベジェ曲線で図形を接続）"
         aria-pressed={props.store.connectorMode() === 'curved'}
         disabled={props.store.busy() || !props.store.doc()}
         onClick={() =>
           props.store.setConnectorMode(prev => (prev === 'curved' ? null : 'curved'))
         }
       >
         <svg viewBox="0 0 16 16" width="14" height="14">
           <circle cx="2.8" cy="12.5" r="1.8" fill="currentColor" />
           <path
             d="M4.2 12.5C8.5 12.5 7.5 3.5 12.5 3.5M9.8 2l3 1.5-1.6 2.9"
             stroke="currentColor"
             stroke-width="1.5"
             stroke-linecap="round"
             stroke-linejoin="round"
             fill="none"
           />
         </svg>
       </button>

          <button
            type="button"
            class={`button button-outline shape-icon-button${
              props.store.lineJump() ? ' is-active' : ''
            }`}
            title={
              props.store.lineJump()
                ? 'コネクター交差の飛び越し記法：ON（クリックでOFF）'
                : 'コネクター交差の飛び越し記法：OFF（クリックでON）'
            }
            aria-pressed={props.store.lineJump()}
            disabled={props.store.busy() || !props.store.doc()}
            onClick={() => props.store.toggleLineJump()}
          >
            <svg viewBox="0 0 16 16" width="14" height="14">
              <line
                x1="8"
                y1="2"
                x2="8"
                y2="14"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
              />
              <path
                d="M2 9h3.2a2.8 2.8 0 0 1 5.6 0H14"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                fill="none"
              />
            </svg>
          </button>
        </div>
        <span class="toolbar-divider" />
        <details ref={containerDetails} class="export-menu">
          <summary
            class="button button-outline"
            style={{ height: '26px', padding: '0 8px', 'font-size': '11px' }}
          >
            コンテナ枠 ▾
          </summary>
          <div class="dropdown" style={{ left: '0', right: 'auto', width: '250px' }}>
            <For each={CONTAINER_PRESETS}>
              {preset => (
                <button
                  type="button"
                  disabled={props.store.busy() || !props.store.doc()}
                  onClick={() => {
                    containerDetails.open = false
                    props.store.addContainer(preset.kind)
                  }}
                >
                  <strong>{preset.label}</strong>
                  <span>{preset.description}</span>
                </button>
              )}
            </For>
          </div>
        </details>
     <details ref={iconPaletteDetails} class="export-menu">
       <summary
         class="button button-outline"
         style={{ height: '26px', padding: '0 8px', 'font-size': '11px' }}
       >
         構成図アイコン ▾
       </summary>
       <div class="dropdown diagram-icon-dropdown">
         <div class="diagram-icon-grid">
           <For each={DIAGRAM_ICONS}>
             {spec => (
               <button
                 type="button"
                 class="diagram-icon-tile"
                 title={`${spec.label} (${spec.category})`}
                 disabled={props.store.busy() || !props.store.doc()}
                 onClick={() => {
                   iconPaletteDetails.open = false
                   props.store.addDiagramIcon(spec.kind)
                 }}
               >
                 <span class="diagram-icon-preview" style={{ color: spec.accent }}>
                   {spec.renderPreviewSvg()}
                 </span>
                 <span class="diagram-icon-label">{spec.label}</span>
               </button>
             )}
           </For>
         </div>
       </div>
     </details>

     <span class="toolbar-divider" />
     <button
       type="button"
       class="button button-outline"
       style={{ height: '26px', padding: '0 9px', 'font-size': '11px' }}
       disabled={props.store.busy()}
       onClick={() => props.store.setD2EditorOpen(true)}
     >
       D2 コード編集
     </button>

        <div class="toolbar-group">
          <Show when={dimensions()}>
            <span class="slide-dimensions">{dimensions()} px</span>
            <span class="toolbar-divider" />
          </Show>

          <select
            class="zoom-select"
            aria-label="表示倍率"
            value={props.store.zoom()}
            onChange={e => props.store.setZoom(e.currentTarget.value)}
          >
            <option value="fit">画面に合わせる</option>
            <option value="0.5">50%</option>
            <option value="1">100%</option>
            <option value="1.5">150%</option>
            <option value="2">200%</option>
            <Show when={!['fit', '0.5', '1', '1.5', '2'].includes(props.store.zoom())}>
              <option value={props.store.zoom()}>
                {Math.round(Number(props.store.zoom()) * 100)}%
              </option>
            </Show>
          </select>
        </div>
      </div>
    </>
  )
}
