import { Show, For, createMemo } from "solid-js";
import type { EditorStore } from "../state/editorStore";

export default function PropertyPanel(props: { store: EditorStore }) {
  const selected = () => props.store.selectedNodes();
  const singleNode = createMemo(() =>
    selected().length === 1 ? selected()[0] : null,
  );

  const updateSingle = (changes: Record<string, any>) => {
    const node = singleNode();
    if (!node) return;
    props.store.edit([{ type: "update", id: node.id, changes }]);
  };

  return (
    <aside class="panel properties-panel">
      <div class="panel-heading">
        <h2>プロパティ</h2>
      </div>

      <div class="properties-content">
        <Show
          when={selected().length > 0}
          fallback={
            <p class="empty-selection">
              キャンバスまたはレイヤーからオブジェクトを選択してください。
            </p>
          }
        >
          <Show when={singleNode()}>
            {(node) => (
              <>
                <Show when={node().kind === "text"}>
                  <section class="property-section">
                    <h3>テキスト</h3>
                    <label class="field field-full">
                      <span>内容</span>
                      <input
                        type="text"
                        value={node().text}
                        onChange={(e) =>
                          updateSingle({ text: e.currentTarget.value })
                        }
                      />
                    </label>
                    <label class="field field-full">
                      <span>フォント</span>
                      <select
                        value={node().fontFamily}
                        onChange={(e) =>
                          updateSingle({ fontFamily: e.currentTarget.value })
                        }
                      >
                        <For
                          each={[
                            ...new Set([
                              node().fontFamily,
                              ...props.store.fonts().map((f) => f.family),
                            ]),
                          ]}
                        >
                          {(fam) => <option value={fam}>{fam}</option>}
                        </For>
                      </select>
                    </label>
                    <div class="property-grid">
                      <label class="field">
                        <span>サイズ</span>
                        <input
                          type="number"
                          step="any"
                          min="0.1"
                          value={node().fontSize}
                          onChange={(e) =>
                            updateSingle({
                              fontSize: Number(e.currentTarget.value),
                            })
                          }
                        />
                      </label>
                      <label class="field">
                        <span>配置</span>
                        <select
                          value={node().anchor}
                          onChange={(e) =>
                            updateSingle({ anchor: e.currentTarget.value })
                          }
                        >
                          <option value="start">左揃え</option>
                          <option value="middle">中央</option>
                          <option value="end">右揃え</option>
                        </select>
                      </label>
                    </div>
                  </section>
                </Show>

                <section class="property-section">
                  <h3>塗り (Fill)</h3>
                  <Show when={node().fill}>
                    {(fill) => (
                      <div class="paint-row">
                        <input
                          type="color"
                          value={`#${fill().color}`}
                          onChange={(e) =>
                            updateSingle({
                              fill: {
                                ...fill(),
                                color: e.currentTarget.value
                                  .slice(1)
                                  .toUpperCase(),
                              },
                            })
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={Math.round(fill().opacity * 100)}
                          onChange={(e) =>
                            updateSingle({
                              fill: {
                                ...fill(),
                                opacity: Number(e.currentTarget.value) / 100,
                              },
                            })
                          }
                        />
                        <span>%</span>
                      </div>
                    )}
                  </Show>
                </section>
              </>
            )}
          </Show>

          <section class="property-section">
            <h3>レイヤー順序・操作</h3>
            <div class="property-grid" style={{ "margin-bottom": "8px" }}>
              <button
                type="button"
                class="button button-outline"
                title="一番手前に移動"
                onClick={() => props.store.moveLayerOrder("front")}
              >
                最前面へ
              </button>
              <button
                type="button"
                class="button button-outline"
                title="1つ手前に移動"
                onClick={() => props.store.moveLayerOrder("forward")}
              >
                1つ前面へ
              </button>
              <button
                type="button"
                class="button button-outline"
                title="1つ奥に移動"
                onClick={() => props.store.moveLayerOrder("backward")}
              >
                1つ背面へ
              </button>
              <button
                type="button"
                class="button button-outline"
                title="一番奥に移動"
                onClick={() => props.store.moveLayerOrder("back")}
              >
                最背面へ
              </button>
            </div>



            <button
              type="button"
              class="delete-button"
              onClick={() =>
                props.store.edit(
                  [{ type: "delete", ids: [...props.store.selectedIds()] }],
                  "削除しました",
                )
              }
            >
              選択オブジェクトを削除
            </button>
          </section>
        </Show>
      </div>
    </aside>
  );
}
