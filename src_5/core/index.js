import { createFontRegistry, sha256 } from "./fonts.js";
import { normalizeSvg } from "./normalize.js";
import { encodePptx, validatePptxScene } from "./pptx.js";
import { sceneToSvg } from "./preview.js";

export { sceneToSvg } from "./preview.js";
export { createFontRegistry } from "./fonts.js";
export {
  EditorError,
  createEditorDocument,
  validateEditorDocument,
  applyEditorEdits,
  undoEditorEdit,
  redoEditorEdit,
  replaceEditorDocument,
  exportEditorDocument,
} from "./editor.js";

const encoder = new TextEncoder();
const byteLength = (str) => encoder.encode(str).byteLength;

export class SvgConversionError extends Error {
  constructor(diagnostics) {
    super(
      diagnostics
        .filter((d) => d.severity === "error")
        .map((d) => `${d.code}: ${d.message}`)
        .join("\n"),
    );
    this.name = "SvgConversionError";
    this.diagnostics = diagnostics;
  }
}

function inputCheck(svg, options) {
  if (typeof svg !== "string")
    throw new TypeError("SVG input must be a UTF-8 string.");
  if (byteLength(svg) > 5_000_000)
    throw new RangeError("SVG input exceeds the 5 MB limit.");
  if (!options || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("options must be an object.");
  for (const key of Object.keys(options)) {
    if (!["fonts", "slideWidthInches", "title"].includes(key))
      throw new TypeError(`Unknown conversion option: ${key}`);
  }
  if (
    options.slideWidthInches !== undefined &&
    (!Number.isFinite(options.slideWidthInches) ||
      options.slideWidthInches <= 0 ||
      options.slideWidthInches > 56)
  ) {
    throw new RangeError(
      "slideWidthInches must be greater than 0 and at most 56.",
    );
  }
  if (options.title !== undefined && typeof options.title !== "string")
    throw new TypeError("title must be a string.");
}

export async function lintSvg(svg, options = {}) {
  inputCheck(svg, options);
  let registry;
  try {
    registry = await createFontRegistry(options.fonts ?? []);
  } catch (error) {
    return {
      ok: false,
      scene: null,
      fonts: [],
      diagnostics: [
        {
          severity: "error",
          code: error.code ?? "FONT_LOAD_FAILED",
          message: error.message,
        },
      ],
    };
  }
  const result = normalizeSvg(svg, { resolveText: registry.resolveText });
  if (!result.diagnostics.some((d) => d.severity === "error")) {
    try {
      validatePptxScene(result.scene, {
        slideWidthInches: options.slideWidthInches,
        title: options.title,
      });
    } catch (error) {
      result.diagnostics.push({
        severity: "error",
        code: "PPTX_REPRESENTATION",
        message: error.message,
      });
    }
  }
  return {
    ok: !result.diagnostics.some((d) => d.severity === "error"),
    ...result,
    fonts: registry.manifest,
  };
}

export async function convertSvg(svg, options = {}) {
  const preflight = await lintSvg(svg, options);
  if (!preflight.ok) throw new SvgConversionError(preflight.diagnostics);
  const { scene, diagnostics } = preflight;
  return exportScene(
    scene,
    { sourceSvg: svg, fonts: preflight.fonts, diagnostics },
    options,
  );
}

export async function exportScene(
  scene,
  { sourceSvg, fonts, diagnostics = [], normalizedSvg: authoredSvg },
  options = {},
) {
  const pptx = await encodePptx(scene, {
    slideWidthInches: options.slideWidthInches,
    title: options.title,
  });
  const normalizedSvg = authoredSvg ?? sceneToSvg(scene);

  const manifest = {
    schemaVersion: 1,
    tool: {
      name: "svg-pptx-editor-spa",
      version: "0.4.0",
      runtime: "browser",
    },
    input: { sha256: await sha256(sourceSvg), bytes: byteLength(sourceSvg) },
    options: {
      slideWidthInches: options.slideWidthInches ?? 13.3333333333,
      title: options.title ?? "SVG conversion",
    },
    viewport: { width: scene.width, height: scene.height },
    fonts,
    output: {
      pptxSha256: await sha256(pptx),
      normalizedSvgSha256: await sha256(normalizedSvg),
      editableShapes: scene.nodes.filter((n) => n.kind === "path").length,
      editableTextBoxes: scene.nodes.filter((n) => n.kind === "text").length,
      rasterImages: 0,
    },
    validation: {
      structuralExport: "completed",
      powerPointRendered: false,
      visualComparison: "not-run",
    },
    diagnostics,
  };
  return { pptx, scene, normalizedSvg, manifest, diagnostics };
}
