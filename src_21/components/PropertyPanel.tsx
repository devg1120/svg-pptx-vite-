import { Show, For, createMemo } from 'solid-js'
import type { EditorStore } from '../state/editorStore'
import type { ArrowHeadStyle } from '../core/connectorRouting'

type DashPreset = 'solid' | 'dash' | 'dot' | 'dash-dot'

function detectDashPreset(dash?: number[]): DashPreset {
  if (!dash || dash.length === 0) return 'solid'
  if (dash.length >= 4) return 'dash-dot'
  if (dash[0] <= 2.5) return 'dot'
  return 'dash'
}

function buildDashArray(preset: DashPreset, strokeWidth: number): number[] | undefined {
  const w = Math.max(1, strokeWidth)
  switch (preset) {
    case 'solid':
      return undefined
    case 'dash':
      return [Number((w * 4).toFixed(1)), Number((w * 3).toFixed(1))]
    case 'dot':
      return [Number(w.toFixed(1)), Number((w * 2).toFixed(1))]
    case 'dash-dot':
      return [
        Number((w * 4).toFixed(1)),
        Number((w * 2).toFixed(1)),
        Number(w.toFixed(1)),
        Number((w * 2).toFixed(1)),
      ]
  }
}

export default function PropertyPanel(props: { store: EditorStore }) {
  const selected = () => props.store.selectedNodes()
  const isMulti = createMemo(() => selected().length > 1)
  const singleNode = createMemo(() => (selected().length === 1 ? selected()[0] : null))

  // 選択中のノードを種類別に分類
  const textNodes = createMemo(() => selected().filter((n: any) => n.kind === 'text'))
  const pathNodes = createMemo(() => selected().filter((n: any) => n.kind === 'path'))

  // 代表値（最初の該当ノード）を取得
  const repText = createMemo(() => textNodes()[0] ?? null)
  const repPath = createMemo(() => pathNodes()[0] ?? null)
  const repFillNode = createMemo(() => selected().find((n: any) => n.fill) ?? selected()[0] ?? null)
  const repStrokeNode = createMemo(() => pathNodes().find((n: any) => n.stroke) ?? repPath())
  const repShadowNode = createMemo(() => pathNodes().find((n: any) => n.shadow) ?? repPath())

  // 対象ノード群へ一括で update オペレーションを発行
  const updateTargets = (
    targets: any[],
    buildChanges: (node: any) => Record<string, any> | null,
  ) => {
    const ops = targets
      .map(node => {
        const changes = buildChanges(node)
        if (!changes || Object.keys(changes).length === 0) return null
        return { type: 'update', id: node.id, changes }
      })
      .filter(Boolean)
    if (ops.length > 0) {
      props.store.edit(ops)
    }
  }

  // PropertyPanel コンポーネント内のパス分類付近に追加
  const nonConnectorPaths = createMemo(() =>
    pathNodes().filter((n: any) => !props.store.connectors()[n.id]),
  )
  const currentPortCount = createMemo(() => {
    const first = nonConnectorPaths()[0]
    if (!first) return 1
    return props.store.nodePortCounts()[first.id] ?? 1
  })

  // 選択中のコネクター一覧・代表値・単一選択時ラベルを取得
  const selectedConnectors = createMemo(() =>
    pathNodes()
      .map((n: any) => props.store.connectors()[n.id])
      .filter(Boolean),
  )
  const repConnector = createMemo(() => selectedConnectors()[0] ?? null)
  const singleConnector = createMemo(() =>
    selectedConnectors().length === 1 && selected().length === 1 ? selectedConnectors()[0] : null,
  )
  const singleConnectorLabelText = createMemo(() => {
    const conn = singleConnector()
    if (!conn?.labelId) return ''
    const labelNode = props.store.nodes().find((n: any) => n.id === conn.labelId)
    return labelNode?.kind === 'text' ? labelNode.text : ''
  })

  return (
    <aside class="panel properties-panel">
      <div class="panel-heading">
        <h2>
          プロパティ
          <Show when={isMulti()}>
            <span class="selection-label" style={{ 'margin-left': '8px' }}>
              ({selected().length}件一括)
            </span>
          </Show>
        </h2>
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
          <Show when={isMulti()}>
            <p class="multi-selection-note">
              {selected().length}個のオブジェクトを選択中（図形 {pathNodes().length} / テキスト{' '}
              {textNodes().length}
              ）。変更は該当する全要素に一括適用されます。
            </p>
          </Show>

          {/* テキストプロパティ（テキスト要素が1つ以上選択されている場合） */}
          <Show when={repText()}>
            <section class="property-section">
              <h3>
                テキスト
                <Show when={isMulti()}> ({textNodes().length}件)</Show>
              </h3>

              {/* 文字列内容は単一選択時のみ編集可能 */}
              <Show when={singleNode()}>
                {node => (
                  <label class="field field-full">
                    <span>内容</span>
                    <input
                      type="text"
                      value={node().text}
                      onChange={e => {
                        const val = e.currentTarget.value
                        if (val.trim()) {
                          updateTargets([node()], () => ({ text: val }))
                        }
                      }}
                    />
                  </label>
                )}
              </Show>

              <label class="field field-full">
                <span>フォント</span>
                <select
                  value={repText()!.fontFamily}
                  onChange={e => {
                    const fontFamily = e.currentTarget.value
                    updateTargets(textNodes(), () => ({ fontFamily }))
                  }}
                >
                  <For
                    each={[
                      ...new Set([
                        repText()!.fontFamily,
                        ...props.store.fonts().map(f => f.family),
                      ]),
                    ]}
                  >
                    {fam => <option value={fam}>{fam}</option>}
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
                    value={repText()!.fontSize}
                    onChange={e => {
                      const v = Number(e.currentTarget.value)
                      if (v > 0) {
                        updateTargets(textNodes(), () => ({ fontSize: v }))
                      }
                    }}
                  />
                </label>
                <label class="field">
                  <span>配置</span>
                  <select
                    value={repText()!.anchor}
                    onChange={e => {
                      const anchor = e.currentTarget.value
                      updateTargets(textNodes(), () => ({ anchor }))
                    }}
                  >
                    <option value="start">左揃え</option>
                    <option value="middle">中央</option>
                    <option value="end">右揃え</option>
                  </select>
                </label>
              </div>
            </section>
          </Show>

          {/* 塗り (Fill)：全選択オブジェクト共通 */}
          <section class="property-section">
            <div class="paint-heading">
              <h3>塗り (Fill)</h3>
              {/* 図形が含まれる場合のみ有効/無効トグルを表示（テキストは常に塗り必須） */}
              <Show when={pathNodes().length > 0}>
                <label class="toggle-label">
                  <input
                    type="checkbox"
                    checked={pathNodes().some((n: any) => Boolean(n.fill))}
                    onChange={e => {
                      const checked = e.currentTarget.checked
                      updateTargets(pathNodes(), () => ({
                        fill: checked ? { color: 'EFF6FF', opacity: 1 } : null,
                      }))
                    }}
                  />
                  <span>図形の塗り有効</span>
                </label>
              </Show>
            </div>

            <Show when={repFillNode()?.fill}>
              <div class="paint-row">
                <input
                  type="color"
                  class="paint-swatch"
                  value={`#${repFillNode()!.fill.color}`}
                  onChange={e => {
                    const color = e.currentTarget.value.slice(1).toUpperCase()
                    updateTargets(selected(), node => {
                      // 塗りが有効な要素、またはテキスト要素の色を一括変更
                      if (node.fill) {
                        return { fill: { ...node.fill, color } }
                      }
                      if (node.kind === 'path') {
                        return { fill: { color, opacity: 1 } }
                      }
                      return null
                    })
                  }}
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={Math.round(repFillNode()!.fill.opacity * 100)}
                  onChange={e => {
                    const op = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0))
                    updateTargets(selected(), node =>
                      node.fill ? { fill: { ...node.fill, opacity: op / 100 } } : null,
                    )
                  }}
                />
                <span>%</span>
              </div>
            </Show>
          </section>

          {/* 枠線・ドロップシャドウ（図形が1つ以上選択されている場合） */}
          <Show when={repPath()}>
            <section class="property-section">
              <div class="paint-heading">
                <h3>
                  枠線 (Stroke)
                  <Show when={isMulti()}> ({pathNodes().length}件)</Show>
                </h3>
                <label class="toggle-label">
                  <input
                    type="checkbox"
                    checked={pathNodes().some((n: any) => Boolean(n.stroke))}
                    onChange={e => {
                      const checked = e.currentTarget.checked
                      updateTargets(pathNodes(), () => ({
                        stroke: checked
                          ? {
                              color: '2563EB',
                              opacity: 1,
                              width: 2,
                              linecap: 'round',
                              linejoin: 'round',
                              miterlimit: 4,
                            }
                          : null,
                      }))
                    }}
                  />
                  <span>有効</span>
                </label>
              </div>

              <Show when={repStrokeNode()?.stroke}>
                <div class="paint-row">
                  <input
                    type="color"
                    class="paint-swatch"
                    value={`#${repStrokeNode()!.stroke.color}`}
                    onChange={e => {
                      const color = e.currentTarget.value.slice(1).toUpperCase()
                      updateTargets(pathNodes(), node =>
                        node.stroke ? { stroke: { ...node.stroke, color } } : null,
                      )
                    }}
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={Math.round(repStrokeNode()!.stroke.opacity * 100)}
                    onChange={e => {
                      const op = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0))
                      updateTargets(pathNodes(), node =>
                        node.stroke ? { stroke: { ...node.stroke, opacity: op / 100 } } : null,
                      )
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
                      value={repStrokeNode()!.stroke.width}
                      onChange={e => {
                        const w = Math.max(0.5, Number(e.currentTarget.value) || 1)
                        updateTargets(pathNodes(), node => {
                          if (!node.stroke) return null
                          const preset = detectDashPreset(node.stroke.dash)
                          const nextStroke: any = { ...node.stroke, width: w }
                          const dash = buildDashArray(preset, w)
                          if (dash) nextStroke.dash = dash
                          else delete nextStroke.dash
                          return { stroke: nextStroke }
                        })
                      }}
                    />
                  </label>
                  <label class="field">
                    <span>線種</span>
                    <select
                      value={detectDashPreset(repStrokeNode()!.stroke.dash)}
                      onChange={e => {
                        const preset = e.currentTarget.value as DashPreset
                        updateTargets(pathNodes(), node => {
                          if (!node.stroke) return null
                          const nextStroke: any = { ...node.stroke }
                          const dash = buildDashArray(preset, node.stroke.width)
                          if (dash) nextStroke.dash = dash
                          else delete nextStroke.dash
                          return { stroke: nextStroke }
                        })
                      }}
                    >
                      <option value="solid">実線</option>
                      <option value="dash">破線</option>
                      <option value="dot">点線</option>
                      <option value="dash-dot">一点鎖線</option>
                    </select>
                  </label>
                </div>
              </Show>
            </section>

            <section class="property-section">
              <div class="paint-heading">
                <h3>
                  影 (Drop Shadow)
                  <Show when={isMulti()}> ({pathNodes().length}件)</Show>
                </h3>
                <label class="toggle-label">
                  <input
                    type="checkbox"
                    checked={pathNodes().some((n: any) => Boolean(n.shadow))}
                    onChange={e => {
                      const checked = e.currentTarget.checked
                      updateTargets(pathNodes(), () => ({
                        shadow: checked
                          ? {
                              color: '0F172A',
                              opacity: 0.22,
                              blur: 8,
                              distance: 4,
                              angle: 45,
                            }
                          : null,
                      }))
                    }}
                  />
                  <span>有効</span>
                </label>
              </div>

              <Show when={repShadowNode()?.shadow}>
                <div class="paint-row">
                  <input
                    type="color"
                    class="paint-swatch"
                    value={`#${repShadowNode()!.shadow.color}`}
                    onChange={e => {
                      const color = e.currentTarget.value.slice(1).toUpperCase()
                      updateTargets(pathNodes(), node =>
                        node.shadow ? { shadow: { ...node.shadow, color } } : null,
                      )
                    }}
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={Math.round(repShadowNode()!.shadow.opacity * 100)}
                    onChange={e => {
                      const op = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0))
                      updateTargets(pathNodes(), node =>
                        node.shadow ? { shadow: { ...node.shadow, opacity: op / 100 } } : null,
                      )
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
                      value={repShadowNode()!.shadow.blur}
                      onChange={e => {
                        const blur = Math.max(0, Number(e.currentTarget.value) || 0)
                        updateTargets(pathNodes(), node =>
                          node.shadow ? { shadow: { ...node.shadow, blur } } : null,
                        )
                      }}
                    />
                  </label>
                  <label class="field">
                    <span>距離 (px)</span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="200"
                      value={repShadowNode()!.shadow.distance}
                      onChange={e => {
                        const distance = Math.max(0, Number(e.currentTarget.value) || 0)
                        updateTargets(pathNodes(), node =>
                          node.shadow ? { shadow: { ...node.shadow, distance } } : null,
                        )
                      }}
                    />
                  </label>
                </div>
              </Show>
            </section>
          </Show>

          {/* コネクター接続ポイント数（図形選択時のみ表示） */}
          <Show when={nonConnectorPaths().length > 0}>
            <section class="property-section">
              <h3>
                コネクター接続点
                <Show when={nonConnectorPaths().length > 1}> ({nonConnectorPaths().length}件)</Show>
              </h3>
              <label class="field field-full">
                <span>1辺あたりのポイント数 (均等配置: 1〜8)</span>
                <div style={{ display: 'flex', gap: '6px', 'align-items': 'center' }}>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    step="1"
                    value={currentPortCount()}
                    onChange={e => {
                      const v = Math.max(
                        1,
                        Math.min(8, Math.floor(Number(e.currentTarget.value) || 1)),
                      )
                      props.store.setNodePortCount(
                        nonConnectorPaths().map((n: any) => n.id),
                        v,
                      )
                    }}
                  />
                  {[1, 2, 3, 4].map(preset => (
                    <button
                      type="button"
                      class={`button button-outline${
                        currentPortCount() === preset ? ' is-active' : ''
                      }`}
                      style={{ height: '32px', padding: '0 8px' }}
                      onClick={() =>
                        props.store.setNodePortCount(
                          nonConnectorPaths().map((n: any) => n.id),
                          preset,
                        )
                      }
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </label>
            </section>
          </Show>

          {/* コネクター設定（コネクター選択時のみ表示） */}
          <Show when={repConnector()}>
            <section class="property-section">
              <h3>
                コネクター設定
                <Show when={selectedConnectors().length > 1}>
                  {' '}
                  ({selectedConnectors().length}件)
                </Show>
              </h3>

              <div class="property-grid">
                <label class="field">
                  <span>始点形状</span>
                  <select
                    value={repConnector()!.startArrow ?? 'none'}
                    onChange={e => {
                      const startArrow = e.currentTarget.value as ArrowHeadStyle
                      props.store.setConnectorArrows(
                        selectedConnectors().map((c: any) => c.id),
                        { startArrow },
                      )
                    }}
                  >
                    <option value="none">なし (フラット)</option>
                    <option value="arrow">矢印 (→)</option>
                    <option value="triangle">三角矢印 (▶)</option>
                    <option value="diamond">ひし形 (◆)</option>
                    <option value="circle">丸ドット (●)</option>
                  </select>
                </label>
                <label class="field">
                  <span>終点形状</span>
                  <select
                    value={repConnector()!.endArrow ?? 'arrow'}
                    onChange={e => {
                      const endArrow = e.currentTarget.value as ArrowHeadStyle
                      props.store.setConnectorArrows(
                        selectedConnectors().map((c: any) => c.id),
                        { endArrow },
                      )
                    }}
                  >
                    <option value="none">なし (フラット)</option>
                    <option value="arrow">矢印 (→)</option>
                    <option value="triangle">三角矢印 (▶)</option>
                    <option value="diamond">ひし形 (◆)</option>
                    <option value="circle">丸ドット (●)</option>
                  </select>
                </label>
              </div>


              {/* 中央テキストラベル（単一コネクター選択時のみ表示） */}
              <Show when={singleConnector()}>
                <label class="field field-full" style={{ 'margin-top': '10px' }}>
                  <span>中央ラベル (空欄で削除)</span>
                  <input
                    type="text"
                    placeholder="例: Yes / No / 承認"
                    value={singleConnectorLabelText()}
                    onChange={e => {
                      props.store.setConnectorLabel(singleConnector()!.id, e.currentTarget.value)
                    }}
                    onKeyDown={e => {
                      if (e.isComposing) return
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        props.store.setConnectorLabel(singleConnector()!.id, e.currentTarget.value)
                      }
                    }}
                  />
                </label>

                <div class="paint-heading" style={{ 'margin-top': '8px', 'margin-bottom': '4px' }}>
                  <span style={{ 'font-size': '10px', color: 'var(--text-sub)' }}>
                    ラベル白抜きピル背景
                  </span>
                  <label class="toggle-label">
                    <input
                      type="checkbox"
                      checked={Boolean(singleConnector()!.labelBg)}
                      onChange={() => props.store.toggleConnectorLabelBg(singleConnector()!.id)}
                    />
                    <span>{singleConnector()!.labelBg ? 'ON' : 'OFF'}</span>
                  </label>
                </div>
              </Show>

              {/* 中継点の手動調整トグル（カギ線コネクター単一選択時のみ表示） */}
              <Show when={singleConnector()?.style === 'elbow'}>
                <div class="paint-heading" style={{ 'margin-top': '12px', 'margin-bottom': '4px' }}>
                  <span style={{ 'font-size': '10px', color: 'var(--text-sub)' }}>
                    中継点の手動制御
                  </span>
                  <label class="toggle-label">
                    <input
                      type="checkbox"
                      checked={Boolean(singleConnector()!.manualRoute)}
                      onChange={() => props.store.toggleConnectorManualRoute(singleConnector()!.id)}
                    />
                    <span>{singleConnector()!.manualRoute ? 'ON' : 'OFF (自動)'}</span>
                  </label>
                </div>
              </Show>
            </section>
          </Show>

          <section class="property-section">
            <h3>レイヤー順序・操作</h3>
            <div class="property-grid" style={{ 'margin-bottom': '8px' }}>
              <button
                type="button"
                class="button button-outline"
                title="一番手前に移動"
                onClick={() => props.store.moveLayerOrder('front')}
              >
                最前面へ
              </button>
              <button
                type="button"
                class="button button-outline"
                title="1つ手前に移動"
                onClick={() => props.store.moveLayerOrder('forward')}
              >
                1つ前面へ
              </button>
              <button
                type="button"
                class="button button-outline"
                title="1つ奥に移動"
                onClick={() => props.store.moveLayerOrder('backward')}
              >
                1つ背面へ
              </button>
              <button
                type="button"
                class="button button-outline"
                title="一番奥に移動"
                onClick={() => props.store.moveLayerOrder('back')}
              >
                最背面へ
              </button>
            </div>

            <div class="property-grid" style={{ 'margin-bottom': '8px' }}>
              <button
                type="button"
                class="button button-outline"
                title="選択中の複数オブジェクトをグループ化 (Ctrl+G)"
                disabled={selected().length < 2}
                onClick={() => props.store.groupSelected()}
              >
                グループ化 (Ctrl+G)
              </button>
              <button
                type="button"
                class="button button-outline"
                title="選択中のグループを解除 (Ctrl+Shift+G)"
                disabled={!selected().some((n: any) => props.store.getGroupPrefix(n.id))}
                onClick={() => props.store.ungroupSelected()}
              >
                グループ解除
              </button>
            </div>

            <button
              type="button"
              class="button button-outline"
              style={{ width: '100%', 'margin-bottom': '8px' }}
              onClick={() => props.store.duplicateSelected()}
            >
              選択オブジェクトを複製 (Ctrl+D)
            </button>
            <button
              type="button"
              class="delete-button"
              onClick={() =>
                props.store.edit(
                  [{ type: 'delete', ids: [...props.store.selectedIds()] }],
                  '削除しました',
                )
              }
            >
              選択オブジェクトを削除
            </button>
          </section>
        </Show>
      </div>
    </aside>
  )
}
