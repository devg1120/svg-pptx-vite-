import { onSettled, Show, createSignal } from 'solid-js'
import { createEditorStore } from './state/editorStore'
import Toolbar from './components/Toolbar'
import LayerPanel from './components/LayerPanel'
import Canvas from './components/Canvas'
import PropertyPanel from './components/PropertyPanel'
import D2EditorModal  from './components/D2EditorModal'

export default function App() {
  const store = createEditorStore()
  const [draggingFile, setDraggingFile] = createSignal(false)
  let dropDepth = 0

  onSettled(() => {
    store.initialize()

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return

      const cmd = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      if (e.key === 'Escape') {
        store.selectObject(null)
        return
      }
      if (store.busy() || !store.doc()) return

      if (cmd && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
      } else if (cmd && key === 'y') {
        e.preventDefault()
        store.redo()
      } else if (cmd && key === 'a') {
        e.preventDefault()
        const all = new Set<string>(store.nodes().map((n: any) => n.id))
        store.selectObject(null)
        all.forEach(id => store.selectObject(id, true))
      } else if (cmd && key === 'c') {
        if (store.selectedIds().size) {
          e.preventDefault()
          store.copySelected()
        }
      } else if (cmd && key === 'v') {
        if (store.clipboard().length) {
          e.preventDefault()
          store.pasteObjects()
        }
      } else if (cmd && key === 'd') {
        if (store.selectedIds().size) {
          e.preventDefault()
          store.duplicateSelected()
        }
      } else if (cmd && key === 'g') {
        if (store.selectedIds().size) {
          e.preventDefault()
          if (e.shiftKey) {
            store.ungroupSelected()
          } else if (store.selectedIds().size >= 2) {
            store.groupSelected()
          }
        }
      } else if (
        store.selectedIds().size &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        store.edit([{ type: 'translate', ids: [...store.selectedIds()], dx, dy }])
      } else if (store.selectedIds().size && ['Delete', 'Backspace'].includes(e.key)) {
        e.preventDefault()
        store.edit(
          [{ type: 'delete', ids: [...store.selectedIds()] }],
          'オブジェクトを削除しました',
        )
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    dropDepth = 0
    setDraggingFile(false)
    const file = e.dataTransfer?.files[0]
    if (!file) return
    if (/\.(ttf|otf)$/i.test(file.name)) {
      store.addFontFile(file)
//    } else if (/\.(svg|json)$/i.test(file.name)) {
//      store.importFile(file)
} else if (/\.(svg|json|d2|txt)$/i.test(file.name)) {
  store.importFile(file)


    } else {
      store.setNotice({
        message: '.svg / .json / .ttf / .otf ファイルに対応しています',
        error: true,
      })
    }
  }

  return (
    <div
      class="app-shell"
      onDragEnter={e => {
        if (e.dataTransfer?.types.includes('Files')) {
          e.preventDefault()
          dropDepth++
          setDraggingFile(true)
        }
      }}
      onDragOver={e => e.preventDefault()}
      onDragLeave={() => {
        dropDepth = Math.max(0, dropDepth - 1)
        if (!dropDepth) setDraggingFile(false)
      }}
      onDrop={handleDrop}
    >
      <Toolbar store={store} />

      <Show when={store.notice()}>
        {n => (
          <div class={`notification${n().error ? ' error' : ''}`} role="status">
            <span>{n().message}</span>
            <button type="button" onClick={() => store.setNotice(null)}>
              ×
            </button>
          </div>
        )}
      </Show>

      <main class="editor-layout">
        <LayerPanel store={store} />

        <section class="workspace">
	{/*
          <div class="workspace-caption">
            <span class="status-dot" />
            <span>SLIDE CANVAS</span>
          </div>
*/}
          <Canvas store={store} />
          {/*
          <div class="canvas-hints">
            <span>クリックで選択 · ドラッグで移動</span>
            <span class="hint-separator">·</span>
            <span>右下ハンドルでリサイズ</span>
            <span class="hint-separator">·</span>
            <span>矢印キーで微調整</span>
          </div>
*/}
          <div class="canvas-hints">
            <span>クリックで選択 · ドラッグで移動</span>
            <span class="hint-separator">·</span>
            <span>右下ハンドルでリサイズ</span>
            <span class="hint-separator">·</span>
            <span>矢印キーで微調整</span>
            <span class="hint-separator">·</span>
            <span>ホイールでズーム</span>
          </div>

          <Show when={draggingFile()}>
            <div class="drop-overlay">
              SVG / Project JSON / Font (TTF/OTF) をドロップして読み込み
            </div>
          </Show>
        </section>

        <PropertyPanel store={store} />
      </main>
      <D2EditorModal store={store} />
    </div>
  )
}
