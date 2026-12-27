import { createSignal, createMemo, createEffect } from "solid-js";

import JSZip from "jszip";
import { create } from "fontkit";
import {
  createEditorDocument,
  validateEditorDocument,
  applyEditorEdits,
  undoEditorEdit,
  redoEditorEdit,
  replaceEditorDocument,
  exportEditorDocument,
} from "../core/index.js";

// 1. ファイル先頭付近にインポートを追加
import { inlineSvgStyles } from "../core/inlineSvgStyles";

//import nanumGothicUrl from "../../examples/fonts/NanumGothic-Regular.ttf?url";
import abelRegularUrl from "../../examples/fonts/Abel-Regular.ttf?url";
import notoSansJpUrl from "../../examples/fonts/NotoSansJP-Regular.ttf?url";
import notoSansJpBoldUrl from "../../examples/fonts/NotoSansJP-Bold.ttf?url";

export interface LoadedFontSpec {
  family: string;
  bytes: Uint8Array;
  weight: 400 | 700;
  style: "normal" | "italic";
}

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <rect id="bg-card" x="60" y="60" width="840" height="420" rx="16" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>
  <rect id="accent-bar" x="60" y="60" width="12" height="420" fill="#2563EB"/>
  <circle id="badge" cx="820" cy="140" r="36" fill="#DBEAFE" stroke="#2563EB" stroke-width="3"/>
</svg>`;

const STORAGE_KEY = "svg-pptx-editor-session-v1";
const THEME_STORAGE_KEY = "svg-pptx-editor-theme-v1";

export function createEditorStore() {
  const [doc, setDoc] = createSignal<any>(null);
  const [svgPreview, setSvgPreview] = createSignal<string>("");
  const [docName, setDocName] = createSignal<string>("Untitled.svg");
  const [fonts, setFonts] = createSignal<LoadedFontSpec[]>([]);
  const [selectedIds, setSelectedIds] = createSignal<Set<string>>(new Set());
  const [busy, setBusy] = createSignal<boolean>(false);
  const [notice, setNotice] = createSignal<{
    message: string;
    error: boolean;
  } | null>(null);
  const [zoom, setZoom] = createSignal<string>("fit");
  const [activeExample, setActiveExample] = createSignal<string | null>(null);

  const getInitialTheme = (): "light" | "dark" => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  };

  const [theme, setTheme] = createSignal<"light" | "dark">(getInitialTheme());

  // Solid 2.0 の createEffect(compute, effect) で DOM 属性と localStorage を同期
  createEffect(
    () => theme(),
    (current) => {
      document.documentElement.dataset.theme = current;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, current);
      } catch {
        // ignore
      }
    },
  );

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const preloadBundledFonts = async () => {
    //const urls = [nanumGothicUrl, abelRegularUrl, notoSansJpUrl];
/*
    const urls = [
      nanumGothicUrl,
      abelRegularUrl,
      notoSansJpUrl,
      notoSansJpBoldUrl,
    ];
*/
    // 日本語・英数字の両方を網羅する Noto Sans JP を最優先にする
    const urls = [
      notoSansJpUrl,
      notoSansJpBoldUrl,
      abelRegularUrl,
    ];

    const loaded: LoadedFontSpec[] = [];

    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const bytes = new Uint8Array(await res.arrayBuffer());
        // fontkit でフォント内部の正確な familyName / weight / style を自動判定
        const parsed = create(Buffer.from(bytes));
        const weight = parsed["OS/2"]?.usWeightClass === 700 ? 700 : 400;
        const isItalic = Boolean(
          parsed.italicAngle ||
          parsed.head?.macStyle?.italic ||
          parsed["OS/2"]?.fsSelection?.italic,
        );
        loaded.push({
          family: parsed.familyName,
          bytes,
          weight,
          style: isItalic ? "italic" : "normal",
        });
      } catch {
        // 読み込み失敗時はスキップ
      }
    }

    if (loaded.length) {
      setFonts((prev) => [...prev, ...loaded]);
    }
  };
  /*
  const preloadBundledFonts = async () => {
    const bundled = [
      {
        url: nanumGothicUrl,
        family: "NanumGothic",
        weight: 400 as const,
        style: "normal" as const,
      },
      {
        url: abelRegularUrl,
        family: "Abel",
        weight: 400 as const,
        style: "normal" as const,
      },
    ];
    const loaded: LoadedFontSpec[] = [];
    for (const item of bundled) {
      try {
        const res = await fetch(item.url);
        if (!res.ok) continue;
        const bytes = new Uint8Array(await res.arrayBuffer());
        loaded.push({
          family: item.family,
          bytes,
          weight: item.weight,
          style: item.style,
        });
      } catch {
        // 読み込み失敗時はスキップ
      }
    }
    if (loaded.length) {
      setFonts((prev) => [...prev, ...loaded]);
    }
  };
*/

  let noticeTimer: number | undefined;

  const notify = (message: string, error = false) => {
    window.clearTimeout(noticeTimer);
    setNotice({ message, error });
    if (!error) {
      noticeTimer = window.setTimeout(() => setNotice(null), 4500);
    }
  };

  const conversionOptions = createMemo(() => ({
    fonts: fonts(),
    title: docName().replace(/\.[^.]+$/, ""),
  }));

  const nodes = createMemo(() => doc()?.scene?.nodes ?? []);
  const selectedNodes = createMemo(() =>
    nodes().filter((n: any) => selectedIds().has(n.id)),
  );
  const canUndo = createMemo(() => Boolean(doc()?.history?.past?.length));
  const canRedo = createMemo(() => Boolean(doc()?.history?.future?.length));


  const syncExportAndSave = async (nextDoc: any, nextName = docName()) => {
    const validIds = new Set(nextDoc.scene.nodes.map((n: any) => n.id));
    setSelectedIds(
      (prev) => new Set([...prev].filter((id) => validIds.has(id))),
    );
    // 先にステートを更新して Canvas へ即時反映する
    setDoc(nextDoc);
    setDocName(nextName);
    setSvgPreview(nextDoc.sourceSvg);

    // localStorage への保存は描画フレームをブロックしないよう非同期で逃がす
    window.setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ name: nextName, document: nextDoc }),
        );
      } catch {
        // 容量超過時はセッション内メモリのみで継続
      }
    }, 0);
  };

/*
  const syncExportAndSave = async (nextDoc: any, nextName = docName()) => {
    const exported = await exportEditorDocument(nextDoc, conversionOptions());
    const validIds = new Set(nextDoc.scene.nodes.map((n: any) => n.id));
    setSelectedIds(
      (prev) => new Set([...prev].filter((id) => validIds.has(id))),
    );
    setDoc(nextDoc);
    setDocName(nextName);
    setSvgPreview(exported.normalizedSvg);

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ name: nextName, document: nextDoc }),
      );
    } catch {
      // 容量超過時はセッション内メモリのみで継続
    }
  };
*/
  // 初期化（保存済みセッションがあれば復元）
  const initialize = async () => {
    setBusy(true);
    try {
      await preloadBundledFonts();
      const savedRaw = localStorage.getItem(STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        const restored = await validateEditorDocument(
          saved.document,
          conversionOptions(),
        );
        await syncExportAndSave(restored, saved.name || "Restored.svg");
        return;
      }
      const initial = await createEditorDocument(
        DEFAULT_SVG,
        conversionOptions(),
      );
      await syncExportAndSave(initial, "Sample.svg");
    } catch (e: any) {
      // フォント未登録等で復元できない場合はデフォルトSVGで開始
      const fallback = await createEditorDocument(DEFAULT_SVG, { fonts: [] });
      await syncExportAndSave(fallback, "Sample.svg");
      notify(e.message || "初期スライドを読み込みました", false);
    } finally {
      setBusy(false);
    }
  };

  // 編集トランザクション実行
  const edit = async (operations: any[], successMessage?: string) => {
    const current = doc();
    if (!current || busy()) return false;
    setBusy(true);
    try {
      const next = await applyEditorEdits(
        current,
        { baseRevision: current.revision, actor: "human", operations },
        conversionOptions(),
      );
      await syncExportAndSave(next);
      if (successMessage) notify(successMessage);
      return true;
    } catch (e: any) {
      notify(e.message || "変更の適用に失敗しました", true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    const current = doc();
    if (!current || !canUndo() || busy()) return;
    setBusy(true);
    try {
      const next = await undoEditorEdit(
        current,
        { baseRevision: current.revision },
        conversionOptions(),
      );
      await syncExportAndSave(next);
    } catch (e: any) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  const redo = async () => {
    const current = doc();
    if (!current || !canRedo() || busy()) return;
    setBusy(true);
    try {
      const next = await redoEditorEdit(
        current,
        { baseRevision: current.revision },
        conversionOptions(),
      );
      await syncExportAndSave(next);
    } catch (e: any) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  // 登録済みフォントの中から、指定テキストの全文字・ウェイトを描画できるフォントを自動選択する
  const pickCompatibleFont = (
    text: string,
    requestedFamily: string,
    weight: 400 | 700 = 400,
  ): string => {
    const registered = fonts();
    //if (!registered.length) return requestedFamily || "NanumGothic";
    if (!registered.length) return requestedFamily || "Noto Sans JP";

    const cleanRequested = requestedFamily
      .trim()
      .replace(/^(['"])(.*)\1$/, "$2");

    const parsedEntries = registered.map((spec) => {
      try {
        return { spec, font: create(Buffer.from(spec.bytes)) };
      } catch {
        return { spec, font: null };
      }
    });

    const hasAllGlyphs = (font: any) => {
      if (!font) return false;
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        if (cp !== undefined && !font.hasGlyphForCodePoint(cp)) {
          return false;
        }
      }
      return true;
    };

    // 1. 元の指定フォント＋指定ウェイトが登録済みかつ全文字対応ならそのまま使う
    const exactMatch = parsedEntries.find(
      (e) =>
        e.spec.family.toLowerCase() === cleanRequested.toLowerCase() &&
        e.spec.weight === weight &&
        hasAllGlyphs(e.font),
    );
    if (exactMatch) return exactMatch.spec.family;

    // 2. 指定ウェイト＋全文字（日本語含む）に対応している登録済みフォントを優先選択
    const capableWithWeight = parsedEntries.find(
      (e) => e.spec.weight === weight && hasAllGlyphs(e.font),
    );
    if (capableWithWeight) return capableWithWeight.spec.family;

    // 3. ウェイト問わず全文字に対応しているフォントをフォールバック選択
    const capable = parsedEntries.find((e) => hasAllGlyphs(e.font));
    if (capable) return capable.spec.family;

    return registered[0].family;
  };

  // SVG / Project JSON インポート
  const importFile = async (file: File) => {
    if (!file || busy()) return;
    setBusy(true);
    try {
      /*
      const text = await file.text();
      const isProject = /\.json$/i.test(file.name);
      const candidate = isProject
        ? await validateEditorDocument(JSON.parse(text), conversionOptions())
        : await createEditorDocument(text, conversionOptions());
*/
      /*
      const rawText = await file.text();
      const isProject = /\.json$/i.test(file.name);
      const text = isProject ? rawText : inlineSvgStyles(rawText);
*/
      const rawText = await file.text();
      const isProject = /\.json$/i.test(file.name);

      const text = isProject
        ? rawText
        : inlineSvgStyles(rawText, (txt, ff, w) =>
            pickCompatibleFont(txt, ff, w),
          );

      const candidate = isProject
        ? await validateEditorDocument(JSON.parse(text), conversionOptions())
        : await createEditorDocument(text, conversionOptions());

      const current = doc();
      const next = current
        ? await replaceEditorDocument(
            current,
            candidate,
            { baseRevision: current.revision },
            conversionOptions(),
          )
        : candidate;

      await syncExportAndSave(next, file.name);
      setActiveExample(null);

      notify(
        isProject ? "プロジェクトを開きました" : "SVGをインポートしました",
      );
    } catch (e: any) {
      notify(e.message || "ファイルの読み込みに失敗しました", true);
    } finally {
      setBusy(false);
    }
  };

  // examples/ 内のサンプルSVGをID指定で読み込む
  const loadExample = async (exampleId: string) => {
    if (!exampleId || busy()) return;
    const item = EXAMPLE_LIST.find((ex) => ex.id === exampleId);
    if (!item) return;

    setBusy(true);
    try {
      const processedSvg = inlineSvgStyles(item.svg, (txt, ff, w) =>
        pickCompatibleFont(txt, ff, w),
      );
      const candidate = await createEditorDocument(
        processedSvg,
        conversionOptions(),
      );
      const current = doc();
      const next = current
        ? await replaceEditorDocument(
            current,
            candidate,
            { baseRevision: current.revision },
            conversionOptions(),
          )
        : candidate;

      const fileName = item.id.split("/").pop() || item.id;
      await syncExportAndSave(next, fileName);
      setActiveExample(item.id);

      notify(`サンプルを読み込みました: ${item.label}`);
    } catch (e: any) {
      notify(e.message || "サンプルの読み込みに失敗しました", true);
    } finally {
      setBusy(false);
    }
  };
  /*
  const loadExample = async (exampleId: string) => {
    if (!exampleId || busy()) return;
    const item = EXAMPLE_LIST.find((ex) => ex.id === exampleId);
    if (!item) return;

    setBusy(true);
    try {
      const candidate = await createEditorDocument(
        item.svg,
        conversionOptions(),
      );
      const current = doc();
      const next = current
        ? await replaceEditorDocument(
            current,
            candidate,
            { baseRevision: current.revision },
            conversionOptions(),
          )
        : candidate;

      const fileName = item.id.split("/").pop() || item.id;
      await syncExportAndSave(next, fileName);
      //setActiveExample(item.label);
      setActiveExample(item.id);

      notify(`サンプルを読み込みました: ${item.label}`);
    } catch (e: any) {
      notify(e.message || "サンプルの読み込みに失敗しました", true);
    } finally {
      setBusy(false);
    }
  };
*/

  const stepExample = async (delta: -1 | 1) => {
    if (!EXAMPLE_LIST.length || busy()) return;
    const currentId = activeExample();
    const idx = currentId
      ? EXAMPLE_LIST.findIndex((ex) => ex.id === currentId)
      : -1;

    const nextIdx =
      idx === -1
        ? delta === 1
          ? 0
          : EXAMPLE_LIST.length - 1
        : (idx + delta + EXAMPLE_LIST.length) % EXAMPLE_LIST.length;

    await loadExample(EXAMPLE_LIST[nextIdx].id);
  };

  // TTF / OTF フォントファイルの登録（fontkit でメタデータを自動抽出）
  const addFontFile = async (file: File) => {
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = create(Buffer.from(bytes));
      const weight = parsed["OS/2"]?.usWeightClass === 700 ? 700 : 400;
      const isItalic = Boolean(
        parsed.italicAngle ||
        parsed.head?.macStyle?.italic ||
        parsed["OS/2"]?.fsSelection?.italic,
      );
      const style = isItalic ? "italic" : "normal";

      const newSpec: LoadedFontSpec = {
        family: parsed.familyName,
        bytes,
        weight,
        style,
      };

      const filtered = fonts().filter(
        (f) =>
          !(
            f.family.toLowerCase() === newSpec.family.toLowerCase() &&
            f.weight === newSpec.weight &&
            f.style === newSpec.style
          ),
      );
      setFonts([...filtered, newSpec]);
      notify(`フォント登録完了: ${newSpec.family} (${weight} / ${style})`);
    } catch (e: any) {
      notify(`フォントの読み込みに失敗しました: ${e.message}`, true);
    } finally {
      setBusy(false);
    }
  };

  // 各種エクスポート（PPTX / SVG / Project JSON / ZIP）
  const downloadFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const exportArtifact = async (type: "pptx" | "svg" | "json" | "zip") => {
    const current = doc();
    if (!current || busy()) return;
    setBusy(true);
    try {
      const result = await exportEditorDocument(current, conversionOptions());
      if (type === "pptx") {
        downloadFile(
          new Blob([result.pptx], {
            type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          }),
          "editable.pptx",
        );
      } else if (type === "svg") {
        downloadFile(
          new Blob([result.normalizedSvg], {
            type: "image/svg+xml;charset=utf-8",
          }),
          "updated.svg",
        );
      } else if (type === "json") {
        downloadFile(
          new Blob([JSON.stringify(current, null, 2)], {
            type: "application/json",
          }),
          "project.json",
        );
      } else if (type === "zip") {
        const zip = new JSZip();
        zip.file("source.svg", current.sourceSvg);
        zip.file("updated.svg", result.normalizedSvg);
        zip.file("editable.pptx", result.pptx);
        zip.file("project.json", JSON.stringify(current, null, 2));
        zip.file("report.json", JSON.stringify(result.manifest, null, 2));
        const blob = await zip.generateAsync({
          type: "blob",
          compression: "DEFLATE",
        });
        downloadFile(blob, "edited-slide.zip");
      }
      notify("ダウンロードを開始しました");
    } catch (e: any) {
      notify(e.message || "エクスポートに失敗しました", true);
    } finally {
      setBusy(false);
    }
  };

  const selectObject = (id: string | null, additive = false) => {
    if (id === null) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(additive ? prev : []);
      if (additive && next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return {
    doc,
    svgPreview,
    docName,
    activeExample,
    theme,
    toggleTheme,
    fonts,
    selectedIds,
    selectedNodes,
    nodes,
    busy,
    notice,
    setNotice,
    zoom,
    setZoom,
    canUndo,
    canRedo,
    initialize,
    edit,
    undo,
    redo,
    importFile,
    loadExample,
    stepExample,
    addFontFile,
    exportArtifact,
    selectObject,
  };
}

export type EditorStore = ReturnType<typeof createEditorStore>;

// 1. ファイル上部（import群の下あたり）に追記
const rawExampleModules = import.meta.glob("../../examples/**/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export interface ExampleItem {
  id: string;
  label: string;
  svg: string;
}

export const EXAMPLE_LIST: ExampleItem[] = Object.entries(rawExampleModules)
  .map(([path, svg]) => {
    // "../../examples/evaluation/architecture.svg" -> "evaluation / architecture.svg"
    const shortPath = path.replace(/^.*\/examples\//, "");
    return {
      id: shortPath,
      label: shortPath.replace("/", " / "),
      svg,
    };
  })
  .sort((a, b) => a.id.localeCompare(b.id));
