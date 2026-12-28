import { For, Show, createMemo, createEffect } from "solid-js";
import type { EditorStore } from "../state/editorStore";

export default function LayerPanel(props: { store: EditorStore }) {
  let layerListRef!: HTMLDivElement;
  const reversedNodes = createMemo(() => [...props.store.nodes()].reverse());

  // キャンバス等で選択状態が変わったら、該当レイヤー行を自動で表示範囲内にスクロール＆フォーカス
  createEffect(
    () => props.store.selectedIds(),
    (ids) => {
      if (!ids.size || !layerListRef) return;
      // DOMの aria-pressed 更新後に実行
      setTimeout(() => {
        const firstId = [...ids][0];
        const targetRow =
          layerListRef.querySelector<HTMLElement>(
            `.layer-row[data-layer-id="${CSS.escape(firstId)}"]`,
          ) ??
          layerListRef.querySelector<HTMLElement>(
            '.layer-row[aria-pressed="true"]',
          );

        if (targetRow) {
          targetRow.scrollIntoView({
            block: "nearest",
            behavior: "smooth",
          });
          targetRow.focus({ preventScroll: true });
        }
      }, 0);
    },
  );

  return (
    <aside class="panel layers-panel">
      <div class="panel-heading">
        <h2>レイヤー ({props.store.nodes().length})</h2>
      </div>
      <div ref={layerListRef} class="layer-list">
        <Show
          when={reversedNodes().length}
          fallback={<p class="empty-layer-message">オブジェクトがありません</p>}
        >
          <For each={reversedNodes()}>
            {(rawNode: any) => {
              const node = () =>
                typeof rawNode === "function" ? rawNode() : rawNode;
              const isSelected = () => props.store.selectedIds().has(node().id);

              return (
                <button
                  type="button"
                  class={`layer-row${isSelected() ? " is-selected" : ""}`}
                  data-layer-id={node().id}
                  aria-pressed={isSelected()}
                  onClick={(e) =>
                    props.store.selectObject(node().id, e.shiftKey)
                  }
                >
                  <span class="layer-icon">
                    {node().kind === "text" ? "T" : "◇"}
                  </span>
                  <span class="layer-name">
                    {props.store.getGroupPrefix(node().id) ? "📦 " : ""}
                    {node().kind === "text"
                      ? node().text
                      : node().id.replace(/^(grp-[a-z0-9]+--)+/, "")}
                  </span>
                </button>
              );
            }}
          </For>
        </Show>
      </div>
    </aside>
  );
}
