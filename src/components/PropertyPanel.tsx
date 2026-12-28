import { Show, For, createMemo } from "solid-js";
import type { EditorStore } from "../state/editorStore";

type DashPreset = "solid" | "dash" | "dot" | "dash-dot";

function detectDashPreset(dash?: number[]): DashPreset {
  if (!dash || dash.length === 0) return "solid";
  if (dash.length >= 4) return "dash-dot";
  if (dash[0] <= 2.5) return "dot";
  return "dash";
}

function buildDashArray(
  preset: DashPreset,
  strokeWidth: number,
): number[] | undefined {
  const w = Math.max(1, strokeWidth);
  switch (preset) {
    case "solid":
      return undefined;
    case "dash":
      return [Number((w * 4).toFixed(1)), Number((w * 3).toFixed(1))];
    case "dot":
      return [Number(w.toFixed(1)), Number((w * 2).toFixed(1))];
    case "dash-dot":
      return [
        Number((w * 4).toFixed(1)),
        Number((w * 2).toFixed(1)),
        Number(w.toFixed(1)),
        Number((w * 2).toFixed(1)),
      ];
  }
}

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
                        onChange={(e) => {
                          const val = e.currentTarget.value;
                          if (val.trim()) updateSingle({ text: val });
                        }}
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
                          onChange={(e) => {
                            const v = Number(e.currentTarget.value);
                            if (v > 0) updateSingle({ fontSize: v });
                          }}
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
                  <div class="paint-heading">
                    <h3>塗り (Fill)</h3>
                    <Show when={node().kind === "path"}>
                      <label class="toggle-label">
                        <input
                          type="checkbox"
                          checked={Boolean(node().fill)}
                          onChange={(e) =>
                            updateSingle({
                              fill: e.currentTarget.checked
                                ? { color: "EFF6FF", opacity: 1 }
                                : null,
                            })
                          }
                        />
                        <span>有効</span>
                      </label>
                    </Show>
                  </div>
                  <Show when={node().fill}>
                    {(fill) => (
                      <div class="paint-row">
                        <input
                          type="color"
                          class="paint-swatch"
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
                          onChange={(e) => {
                            const op = Math.max(
                              0,
                              Math.min(100, Number(e.currentTarget.value) || 0),
                            );
                            updateSingle({
                              fill: { ...fill(), opacity: op / 100 },
                            });
                          }}
                        />
                        <span>%</span>
                      </div>
                    )}
                  </Show>
                </section>
                <Show when={node().kind === "path"}>
                  <section class="property-section">
                    <div class="paint-heading">
                      <h3>枠線 (Stroke)</h3>
                      <label class="toggle-label">
                        <input
                          type="checkbox"
                          checked={Boolean(node().stroke)}
                          onChange={(e) =>
                            updateSingle({
                              stroke: e.currentTarget.checked
                                ? {
                                    color: "2563EB",
                                    opacity: 1,
                                    width: 2,
                                    linecap: "round",
                                    linejoin: "round",
                                    miterlimit: 4,
                                  }
                                : null,
                            })
                          }
                        />
                        <span>有効</span>
                      </label>
                    </div>
                    <Show when={node().stroke}>
                      {(stroke) => (
                        <>
                          <div class="paint-row">
                            <input
                              type="color"
                              class="paint-swatch"
                              value={`#${stroke().color}`}
                              onChange={(e) =>
                                updateSingle({
                                  stroke: {
                                    ...stroke(),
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
                              value={Math.round(stroke().opacity * 100)}
                              onChange={(e) => {
                                const op = Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    Number(e.currentTarget.value) || 0,
                                  ),
                                );
                                updateSingle({
                                  stroke: { ...stroke(), opacity: op / 100 },
                                });
                              }}
                            />
                            <span>%</span>
                          </div>
                          <div class="property-grid">
                            <label class="field">
                              <span>太さ (px)</span>
                              <input
                                type="number"
                                step="0.5"
                                min="0.5"
                                max="100"
                                value={stroke().width}
                                onChange={(e) => {
                                  const w = Math.max(
                                    0.5,
                                    Number(e.currentTarget.value) || 1,
                                  );
                                  const preset = detectDashPreset(stroke().dash);
                                  const nextStroke: any = {
                                    ...stroke(),
                                    width: w,
                                  };
                                  const dash = buildDashArray(preset, w);
                                  if (dash) nextStroke.dash = dash;
                                  else delete nextStroke.dash;
                                  updateSingle({ stroke: nextStroke });
                                }}
                              />
                            </label>
                            <label class="field">
                              <span>線種</span>
                              <select
                                value={detectDashPreset(stroke().dash)}
                                onChange={(e) => {
                                  const preset = e.currentTarget
                                    .value as DashPreset;
                                  const nextStroke: any = { ...stroke() };
                                  const dash = buildDashArray(
                                    preset,
                                    stroke().width,
                                  );
                                  if (dash) nextStroke.dash = dash;
                                  else delete nextStroke.dash;
                                  updateSingle({ stroke: nextStroke });
                                }}
                              >
                                <option value="solid">実線</option>
                                <option value="dash">破線</option>
                                <option value="dot">点線</option>
                                <option value="dash-dot">一点鎖線</option>
                              </select>
                            </label>
                          </div>
                        </>
                      )}
                    </Show>
                  </section>

                  <section class="property-section">
                    <div class="paint-heading">
                      <h3>影 (Drop Shadow)</h3>
                      <label class="toggle-label">
                        <input
                          type="checkbox"
                          checked={Boolean(node().shadow)}
                          onChange={(e) =>
                            updateSingle({
                              shadow: e.currentTarget.checked
                                ? {
                                    color: "0F172A",
                                    opacity: 0.22,
                                    blur: 8,
                                    distance: 4,
                                    angle: 45,
                                  }
                                : null,
                            })
                          }
                        />
                        <span>有効</span>
                      </label>
                    </div>
                    <Show when={node().shadow}>
                      {(shadow) => (
                        <>
                          <div class="paint-row">
                            <input
                              type="color"
                              class="paint-swatch"
                              value={`#${shadow().color}`}
                              onChange={(e) =>
                                updateSingle({
                                  shadow: {
                                    ...shadow(),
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
                              value={Math.round(shadow().opacity * 100)}
                              onChange={(e) => {
                                const op = Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    Number(e.currentTarget.value) || 0,
                                  ),
                                );
                                updateSingle({
                                  shadow: { ...shadow(), opacity: op / 100 },
                                });
                              }}
                            />
                            <span>%</span>
                          </div>
                          <div class="property-grid">
                            <label class="field">
                              <span>ぼかし (px)</span>
                              <input
                                type="number"
                                step="1"
                                min="0"
                                max="100"
                                value={shadow().blur}
                                onChange={(e) =>
                                  updateSingle({
                                    shadow: {
                                      ...shadow(),
                                      blur: Math.max(
                                        0,
                                        Number(e.currentTarget.value) || 0,
                                      ),
                                    },
                                  })
                                }
                              />
                            </label>
                            <label class="field">
                              <span>距離 (px)</span>
                              <input
                                type="number"
                                step="1"
                                min="0"
                                max="200"
                                value={shadow().distance}
                                onChange={(e) =>
                                  updateSingle({
                                    shadow: {
                                      ...shadow(),
                                      distance: Math.max(
                                        0,
                                        Number(e.currentTarget.value) || 0,
                                      ),
                                    },
                                  })
                                }
                              />
                            </label>
                          </div>
                        </>
                      )}
                    </Show>
                  </section>
                </Show>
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
              class="button button-outline"
              style={{ width: "100%", "margin-bottom": "8px" }}
              onClick={() => props.store.duplicateSelected()}
            >
              選択オブジェクトを複製 (Ctrl+D)
            </button>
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
