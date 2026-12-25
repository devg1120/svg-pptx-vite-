import { Show } from 'solid-js';
import type { EditorStore } from '../state/editorStore';

export default function Toolbar(props: { store: EditorStore }) {
  let svgInput!: HTMLInputElement;
  let fontInput!: HTMLInputElement;

  return (
    <header class="toolbar">
      <div class="toolbar-group">
        <strong class="document-name">{props.store.docName()}</strong>
        <Show when={props.store.doc()}>
          {d => <span class="badge">rev {d().revision}</span>}
        </Show>
      </div>

      <div class="toolbar-group">
        <button type="button" class="button" disabled={props.store.busy()} onClick={() => svgInput.click()}>
          SVG / Project 開く
        </button>
        <button type="button" class="button" disabled={props.store.busy()} onClick={() => fontInput.click()}>
          フォント追加 ({props.store.fonts().length})
        </button>

        <input
          ref={svgInput}
          type="file"
          accept=".svg,.json"
          hidden
          onChange={e => {
            const file = e.currentTarget.files?.[0];
            if (file) props.store.importFile(file);
            e.currentTarget.value = '';
          }}
        />
        <input
          ref={fontInput}
          type="file"
          accept=".ttf,.otf"
          hidden
          onChange={e => {
            const file = e.currentTarget.files?.[0];
            if (file) props.store.addFontFile(file);
            e.currentTarget.value = '';
          }}
        />
      </div>

      <div class="toolbar-group">
        <button type="button" class="button" disabled={props.store.busy() || !props.store.canUndo()} onClick={props.store.undo}>
          戻す (Undo)
        </button>
        <button type="button" class="button" disabled={props.store.busy() || !props.store.canRedo()} onClick={props.store.redo}>
          やり直す (Redo)
        </button>

        <select value={props.store.zoom()} onChange={e => props.store.setZoom(e.currentTarget.value)}>
          <option value="fit">画面に合わせる</option>
          <option value="0.5">50%</option>
          <option value="1">100%</option>
          <option value="1.5">150%</option>
          <option value="2">200%</option>
        </select>
      </div>

      <div class="toolbar-group">
        <button type="button" class="button button-primary" disabled={props.store.busy()} onClick={() => props.store.exportArtifact('pptx')}>
          PPTX 出力
        </button>
        <button type="button" class="button" disabled={props.store.busy()} onClick={() => props.store.exportArtifact('svg')}>
          SVG
        </button>
        <button type="button" class="button" disabled={props.store.busy()} onClick={() => props.store.exportArtifact('zip')}>
          ZIP一式
        </button>
      </div>
    </header>
  );
}
