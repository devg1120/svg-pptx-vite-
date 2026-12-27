import { For, Show } from "solid-js";
//import type { EditorStore } from '../state/editorStore';
import { EXAMPLE_LIST, type EditorStore } from "../state/editorStore";

export default function Toolbar(props: { store: EditorStore }) {
  let svgInput!: HTMLInputElement;
  let fontInput!: HTMLInputElement;
  let exportDetails!: HTMLDetailsElement;

  const dimensions = () => {
    const scene = props.store.doc()?.scene;
    return scene
      ? `${Math.round(scene.width)} × ${Math.round(scene.height)}`
      : "";
  };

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
            <Show when={props.store.doc()}>
              {(d) => <span>revision {d().revision}</span>}
            </Show>
            <span class="meta-dot">·</span>
            <span>ブラウザ内自動保存</span>
          </div>
        </div>
        {/*
          <select
            id="sample-select"
            class="header-sample-select"
            aria-label="サンプル図解を選択"
            disabled={props.store.busy()}
            value={props.store.activeExample() ?? ""}
            onChange={(e) => {
              const id = e.currentTarget.value;
              if (id) props.store.loadExample(id);
            }}
          >
            <option value="" disabled>
              サンプルを選択 ({EXAMPLE_LIST.length}件)…
            </option>
            <For each={EXAMPLE_LIST}>
              {(item) => <option value={item.id}>{item.label}</option>}
            </For>
          </select>
*/}
        <div class="sample-nav-group">
          <select
            id="sample-select"
            class="header-sample-select"
            aria-label="サンプル図解を選択"
            disabled={props.store.busy()}
            value={props.store.activeExample() ?? ""}
            onChange={(e) => {
              const id = e.currentTarget.value;
              if (id) props.store.loadExample(id);
            }}
          >
            <option value="" disabled>
              サンプルを選択 ({EXAMPLE_LIST.length}件)…
            </option>
            <For each={EXAMPLE_LIST}>
              {(item) => <option value={item.id}>{item.label}</option>}
            </For>
          </select>

          <button
            type="button"
            class="button button-outline sample-step-button"
            title="前のサンプル"
            aria-label="前のサンプル"
            disabled={props.store.busy() || EXAMPLE_LIST.length === 0}
            onClick={() => props.store.stepExample(-1)}
          >
            ▲
          </button>
          <button
            type="button"
            class="button button-outline sample-step-button"
            title="次のサンプル"
            aria-label="次のサンプル"
            disabled={props.store.busy() || EXAMPLE_LIST.length === 0}
            onClick={() => props.store.stepExample(1)}
          >
            ▼
          </button>
        </div>

        <div class="file-actions">
          <button
            type="button"
            class="button button-outline theme-toggle-button"
            title={
              props.store.theme() === "dark"
                ? "ライトモードに切り替え"
                : "ダークモードに切り替え"
            }
            aria-label={
              props.store.theme() === "dark"
                ? "ライトモードに切り替え"
                : "ダークモードに切り替え"
            }
            onClick={props.store.toggleTheme}
          >
            {props.store.theme() === "dark" ? "☀️ Light" : "🌙 Dark"}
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
                  "現在の作業内容と保存済みセッションをリセットして初期スライドに戻しますか？",
                )
              ) {
                props.store.resetSession();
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
                  "現在の作業内容と保存済みセッションをリセットして初期スライドに戻しますか？",
                )
              ) {
                props.store.show_sample();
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
                  exportDetails.open = false;
                  props.store.exportArtifact("pptx");
                }}
              >
                <strong>PowerPoint (.pptx)</strong>
                <span>編集可能なネイティブ図形・テキストとして出力</span>
              </button>
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false;
                  props.store.exportArtifact("svg");
                }}
              >
                <strong>正規化 SVG (.svg)</strong>
                <span>現在の編集状態を反映したSVGを保存</span>
              </button>
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false;
                  props.store.exportArtifact("json");
                }}
              >
                <strong>プロジェクト保存 (.json)</strong>
                <span>編集履歴を含むプロジェクトデータ</span>
              </button>
              <button
                type="button"
                disabled={props.store.busy()}
                onClick={() => {
                  exportDetails.open = false;
                  props.store.exportArtifact("zip");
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
            accept=".svg,.json"
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) props.store.importFile(file);
              e.currentTarget.value = "";
            }}
          />
          <input
            ref={fontInput}
            type="file"
            accept=".ttf,.otf"
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) props.store.addFontFile(file);
              e.currentTarget.value = "";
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
          <button
            type="button"
            class="button button-outline toolbar-add-button"
            title="テキストを追加"
            disabled={props.store.busy() || !props.store.doc()}
            onClick={() => props.store.addObject("text")}
          >
            ＋ テキスト
          </button>
          <button
            type="button"
            class="button button-outline toolbar-add-button"
            title="矩形（ボックス）を追加"
            disabled={props.store.busy() || !props.store.doc()}
            onClick={() => props.store.addObject("rect")}
          >
            ＋ 矩形
          </button>
          <button
            type="button"
            class="button button-outline toolbar-add-button"
            title="矢印を追加"
            disabled={props.store.busy() || !props.store.doc()}
            onClick={() => props.store.addObject("arrow")}
          >
            ＋ 矢印
          </button>

        </div>




        <div class="toolbar-group">
          <Show when={dimensions()}>
            <span class="slide-dimensions">{dimensions()} px</span>
            <span class="toolbar-divider" />
          </Show>

          <select
            class="zoom-select"
            aria-label="表示倍率"
            value={props.store.zoom()}
            onChange={(e) => props.store.setZoom(e.currentTarget.value)}
          >
            <option value="fit">画面に合わせる</option>
            <option value="0.5">50%</option>
            <option value="1">100%</option>
            <option value="1.5">150%</option>
            <option value="2">200%</option>
            <Show
              when={
                !["fit", "0.5", "1", "1.5", "2"].includes(props.store.zoom())
              }
            >
              <option value={props.store.zoom()}>
                {Math.round(Number(props.store.zoom()) * 100)}%
              </option>
            </Show>
          </select>
        </div>
      </div>
    </>
  );
}
