import { createSignal, createMemo } from 'solid-js';
import JSZip from 'jszip';
import { create } from 'fontkit';
import {
  createEditorDocument,
  validateEditorDocument,
  applyEditorEdits,
  undoEditorEdit,
  redoEditorEdit,
  replaceEditorDocument,
  exportEditorDocument,
} from '../core/index.js';

export interface LoadedFontSpec {
  family: string;
  bytes: Uint8Array;
  weight: 400 | 700;
  style: 'normal' | 'italic';
}

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <rect id="bg-card" x="60" y="60" width="840" height="420" rx="16" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>
  <rect id="accent-bar" x="60" y="60" width="12" height="420" fill="#2563EB"/>
  <circle id="badge" cx="820" cy="140" r="36" fill="#DBEAFE" stroke="#2563EB" stroke-width="3"/>
</svg>`;

const STORAGE_KEY = 'svg-pptx-editor-session-v1';

export function createEditorStore() {
  const [doc, setDoc] = createSignal<any>(null);
  const [svgPreview, setSvgPreview] = createSignal<string>('');
  const [docName, setDocName] = createSignal<string>('Untitled.svg');
  const [fonts, setFonts] = createSignal<LoadedFontSpec[]>([]);
  const [selectedIds, setSelectedIds] = createSignal<Set<string>>(new Set());
  const [busy, setBusy] = createSignal<boolean>(false);
  const [notice, setNotice] = createSignal<{ message: string; error: boolean } | null>(null);
  const [zoom, setZoom] = createSignal<string>('fit');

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
    title: docName().replace(/\.[^.]+$/, ''),
  }));

  const nodes = createMemo(() => doc()?.scene?.nodes ?? []);
  const selectedNodes = createMemo(() => nodes().filter((n: any) => selectedIds().has(n.id)));
  const canUndo = createMemo(() => Boolean(doc()?.history?.past?.length));
  const canRedo = createMemo(() => Boolean(doc()?.history?.future?.length));

  const syncExportAndSave = async (nextDoc: any, nextName = docName()) => {
    const exported = await exportEditorDocument(nextDoc, conversionOptions());
    const validIds = new Set(nextDoc.scene.nodes.map((n: any) => n.id));
    setSelectedIds(prev => new Set([...prev].filter(id => validIds.has(id))));
    setDoc(nextDoc);
    setDocName(nextName);
    setSvgPreview(exported.normalizedSvg);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: nextName, document: nextDoc }));
    } catch {
      // 容量超過時はセッション内メモリのみで継続
    }
  };

  // 初期化（保存済みセッションがあれば復元）
  const initialize = async () => {
    setBusy(true);
    try {
      const savedRaw = localStorage.getItem(STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        const restored = await validateEditorDocument(saved.document, conversionOptions());
        await syncExportAndSave(restored, saved.name || 'Restored.svg');
        return;
      }
      const initial = await createEditorDocument(DEFAULT_SVG, conversionOptions());
      await syncExportAndSave(initial, 'Sample.svg');
    } catch (e: any) {
      // フォント未登録等で復元できない場合はデフォルトSVGで開始
      const fallback = await createEditorDocument(DEFAULT_SVG, { fonts: [] });
      await syncExportAndSave(fallback, 'Sample.svg');
      notify(e.message || '初期スライドを読み込みました', false);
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
        { baseRevision: current.revision, actor: 'human', operations },
        conversionOptions()
      );
      await syncExportAndSave(next);
      if (successMessage) notify(successMessage);
      return true;
    } catch (e: any) {
      notify(e.message || '変更の適用に失敗しました', true);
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
      const next = await undoEditorEdit(current, { baseRevision: current.revision }, conversionOptions());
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
      const next = await redoEditorEdit(current, { baseRevision: current.revision }, conversionOptions());
      await syncExportAndSave(next);
    } catch (e: any) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  // SVG / Project JSON インポート
  const importFile = async (file: File) => {
    if (!file || busy()) return;
    setBusy(true);
    try {
      const text = await file.text();
      const isProject = /\.json$/i.test(file.name);
      const candidate = isProject
        ? await validateEditorDocument(JSON.parse(text), conversionOptions())
        : await createEditorDocument(text, conversionOptions());

      const current = doc();
      const next = current
        ? await replaceEditorDocument(current, candidate, { baseRevision: current.revision }, conversionOptions())
        : candidate;

      await syncExportAndSave(next, file.name);
      notify(isProject ? 'プロジェクトを開きました' : 'SVGをインポートしました');
    } catch (e: any) {
      notify(e.message || 'ファイルの読み込みに失敗しました', true);
    } finally {
      setBusy(false);
    }
  };

  // TTF / OTF フォントファイルの登録（fontkit でメタデータを自動抽出）
  const addFontFile = async (file: File) => {
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = create(Buffer.from(bytes));
      const weight = parsed['OS/2']?.usWeightClass === 700 ? 700 : 400;
      const isItalic = Boolean(parsed.italicAngle || parsed.head?.macStyle?.italic || parsed['OS/2']?.fsSelection?.italic);
      const style = isItalic ? 'italic' : 'normal';

      const newSpec: LoadedFontSpec = {
        family: parsed.familyName,
        bytes,
        weight,
        style,
      };

      const filtered = fonts().filter(
        f => !(f.family.toLowerCase() === newSpec.family.toLowerCase() && f.weight === newSpec.weight && f.style === newSpec.style)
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
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const exportArtifact = async (type: 'pptx' | 'svg' | 'json' | 'zip') => {
    const current = doc();
    if (!current || busy()) return;
    setBusy(true);
    try {
      const result = await exportEditorDocument(current, conversionOptions());
      if (type === 'pptx') {
        downloadFile(
          new Blob([result.pptx], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }),
          'editable.pptx'
        );
      } else if (type === 'svg') {
        downloadFile(new Blob([result.normalizedSvg], { type: 'image/svg+xml;charset=utf-8' }), 'updated.svg');
      } else if (type === 'json') {
        downloadFile(new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }), 'project.json');
      } else if (type === 'zip') {
        const zip = new JSZip();
        zip.file('source.svg', current.sourceSvg);
        zip.file('updated.svg', result.normalizedSvg);
        zip.file('editable.pptx', result.pptx);
        zip.file('project.json', JSON.stringify(current, null, 2));
        zip.file('report.json', JSON.stringify(result.manifest, null, 2));
        const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
        downloadFile(blob, 'edited-slide.zip');
      }
      notify('ダウンロードを開始しました');
    } catch (e: any) {
      notify(e.message || 'エクスポートに失敗しました', true);
    } finally {
      setBusy(false);
    }
  };

  const selectObject = (id: string | null, additive = false) => {
    if (id === null) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(prev => {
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
    addFontFile,
    exportArtifact,
    selectObject,
  };
}

export type EditorStore = ReturnType<typeof createEditorStore>;
