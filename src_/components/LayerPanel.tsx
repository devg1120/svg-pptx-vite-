import { For, Show, createMemo } from 'solid-js';
import type { EditorStore } from '../state/editorStore';

export default function LayerPanel(props: { store: EditorStore }) {
  const reversedNodes = createMemo(() => [...props.store.nodes()].reverse());

  return (
    <aside class="panel layer-panel">
      <div class="panel-header">
        <h2>レイヤー ({props.store.nodes().length})</h2>
      </div>
      <div class="layers-list">
        <Show when={reversedNodes().length} fallback={<p class="empty-layer-message">オブジェクトがありません</p>}>
          <For each={reversedNodes()}>
            {node => (
              <button
                type="button"
                class="layer-row"
                aria-pressed={props.store.selectedIds().has(node.id)}
                onClick={e => props.store.selectObject(node.id, e.shiftKey)}
              >
                <span class="layer-icon">{node.kind === 'text' ? 'T' : '◇'}</span>
                <span class="layer-name">{node.kind === 'text' ? node.text : node.id}</span>
              </button>
            )}
          </For>
        </Show>
      </div>
    </aside>
  );
}
