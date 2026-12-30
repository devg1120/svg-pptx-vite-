import { For, Show, createMemo, createEffect } from "solid-js";
import type { EditorStore } from "../state/editorStore";
import { computePathBox } from "../core/connectorRouting";


export default function LayerPanel(props: { store: EditorStore }) {
  let layerListRef!: HTMLDivElement;
  const reversedNodes = createMemo(() => [...props.store.nodes()].reverse());

  // キャンバス等で選択状態が変わったら、該当レイヤー行を自動で表示範囲内にスクロール
  createEffect(
    () => props.store.selectedIds(),
    (ids) => {
      if (!ids.size || !layerListRef) return;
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
        }
      }, 0);
    },
  );


  // オブジェクトの種別・実際の形状に応じたアイコンを返す
  const renderTypeIcon = (node: any) => {
    if (node.kind === "text") {
      return (
        <span class="layer-icon layer-icon-text" title="テキスト">
          T
        </span>
      );
    }

    const conn = props.store.connectors()[node.id];
    if (conn) {
      if (conn.style === "elbow") {
        return (
          <span
            class="layer-icon layer-icon-connector"
            title="カギ線コネクター"
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <circle cx="2.8" cy="4.2" r="1.6" fill="currentColor" />
              <path
                d="M4.4 4.2H8v7.6h4.8M10.5 9.5l2.8 2.3-2.8 2.3"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
              />
            </svg>
          </span>
        );
      }
      return (
        <span class="layer-icon layer-icon-connector" title="直線コネクター">
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
            <circle cx="3" cy="13" r="1.6" fill="currentColor" />
            <path
              d="M4.2 11.8L12.6 3.4M9.2 3.4h3.4v3.4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              fill="none"
            />
          </svg>
        </span>
      );
    }

    // 一般図形：実際の commands からミニチュアSVGを動的生成して形状をそのまま表示
    const box = computePathBox(node.commands ?? []);
    const pad = Math.max(box.width, box.height) * 0.14 || 2;
    const vw = Math.max(1, box.width + pad * 2);
    const vh = Math.max(1, box.height + pad * 2);
    const vx = box.x - pad;
    const vy = box.y - pad;
    const dStr = (node.commands ?? []).map((c: any[]) => c.join(" ")).join(" ");

    const fillHex = node.fill ? `#${node.fill.color}` : "none";
    const strokeHex = node.stroke
      ? `#${node.stroke.color}`
      : node.fill
        ? `#${node.fill.color}`
        : "currentColor";

    return (
      <span class="layer-icon layer-icon-shape" title="図形">
        <svg
          viewBox={`${vx} ${vy} ${vw} ${vh}`}
          width="14"
          height="14"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <path
            d={dStr}
            fill={fillHex}
            fill-opacity={node.fill ? String(node.fill.opacity) : "0"}
            stroke={strokeHex}
            //stroke-width="1.6"
            stroke-width="1.0"
            vector-effect="non-scaling-stroke"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </svg>
      </span>
    );
  };

  // オブジェクトの種別に応じたアイコンを返す（テキスト / カギ線コネクタ / 直線コネクタ / 図形）
  const renderTypeIcon__ = (node: any) => {
    if (node.kind === "text") {
      return (
        <span class="layer-icon layer-icon-text" title="テキスト">
          T
        </span>
      );
    }

    const conn = props.store.connectors()[node.id];
    if (conn) {
      if (conn.style === "elbow") {
        return (
          <span
            class="layer-icon layer-icon-connector"
            title="カギ線コネクター"
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <circle cx="2.8" cy="4.2" r="1.6" fill="currentColor" />
              <path
                d="M4.4 4.2H8v7.6h4.8M10.5 9.5l2.8 2.3-2.8 2.3"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
              />
            </svg>
          </span>
        );
      }
      return (
        <span class="layer-icon layer-icon-connector" title="直線コネクター">
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
            <circle cx="3" cy="13" r="1.6" fill="currentColor" />
            <path
              d="M4.2 11.8L12.6 3.4M9.2 3.4h3.4v3.4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              fill="none"
            />
          </svg>
        </span>
      );
    }

    return (
      <span class="layer-icon layer-icon-shape" title="図形">
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
          <rect
            x="2.8"
            y="3.5"
            width="10.4"
            height="9"
            rx="1.8"
            stroke="currentColor"
            stroke-width="1.5"
            fill="none"
          />
        </svg>
      </span>
    );
  };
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
            {(rawNode: any, index: any) => {
              const node = () =>
                typeof rawNode === "function" ? rawNode() : rawNode;
              const rowIndex = () =>
                typeof index === "function" ? index() : Number(index);
              const isSelected = () => props.store.selectedIds().has(node().id);
              const isTop = () => rowIndex() === 0;
              const isBottom = () => rowIndex() === reversedNodes().length - 1;

              return (
                <div
                  class={`layer-row${isSelected() ? " is-selected" : ""}`}
                  data-layer-id={node().id}
                  aria-pressed={isSelected()}
                >
                  <button
                    type="button"
                    class="layer-select-btn"
                    onClick={(e) =>
                      props.store.selectObject(node().id, e.shiftKey)
                    }
                  >
                    {renderTypeIcon(node())}
                    <span class="layer-name">
                      {props.store.getGroupPrefix(node().id) ? "📦 " : ""}
                      {node().kind === "text"
                        ? node().text
                        : node().id.replace(/^(grp-[a-z0-9]+--)+/, "")}
                    </span>
                  </button>
                  <div class="layer-order-actions">
                    <button
                      type="button"
                      class="layer-order-btn"
                      title="1つ前面へ移動"
                      aria-label="1つ前面へ移動"
                      disabled={props.store.busy() || isTop()}
                      onClick={(e) => {
                        e.stopPropagation();
                        props.store.moveLayerOrder("forward", [node().id]);
                      }}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      class="layer-order-btn"
                      title="1つ背面へ移動"
                      aria-label="1つ背面へ移動"
                      disabled={props.store.busy() || isBottom()}
                      onClick={(e) => {
                        e.stopPropagation();
                        props.store.moveLayerOrder("backward", [node().id]);
                      }}
                    >
                      ▼
                    </button>
                  </div>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </aside>
  );
}
