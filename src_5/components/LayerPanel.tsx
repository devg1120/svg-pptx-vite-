import { For, Show, createMemo } from "solid-js";
//import type { EditorStore } from '../state/editorStore';
//import { EXAMPLE_LIST, type EditorStore } from '../state/editorStore';

export default function LayerPanel(props: { store: EditorStore }) {
  const reversedNodes = createMemo(() => [...props.store.nodes()].reverse());

  return (
    <aside class="panel layers-panel">
      {/*
<div class="examples-control">
        <label for="sample-select">
          選択中: <strong>{props.store.activeExample() ?? 'なし（カスタム / 初期スライド）'}</strong>
        </label>
        <select
          id="sample-select"
          disabled={props.store.busy()}
          onChange={e => {
            const id = e.currentTarget.value;
            e.currentTarget.value = '';
            if (id) props.store.loadExample(id);
          }}
        >
          <option value="">サンプルを切り替え ({EXAMPLE_LIST.length}件)…</option>
          <For each={EXAMPLE_LIST}>
            {item => <option value={item.id}>{item.label}</option>}
          </For>
        </select>
</div>
*/}
      <div class="panel-heading">
        <h2>レイヤー ({props.store.nodes().length})</h2>
      </div>
      <div class="layer-list">
        <Show
          when={reversedNodes().length}
          fallback={<p class="empty-layer-message">オブジェクトがありません</p>}
        >
          <For each={reversedNodes()}>
            {(node) => (
              <button
                type="button"
                class="layer-row"
                aria-pressed={props.store.selectedIds().has(node.id)}
                onClick={(e) => props.store.selectObject(node.id, e.shiftKey)}
              >
                <span class="layer-icon">
                  {node.kind === "text" ? "T" : "◇"}
                </span>
                <span class="layer-name">
                  {node.kind === "text" ? node.text : node.id}
                </span>
              </button>
            )}
          </For>
        </Show>
      </div>
    </aside>
  );
}
