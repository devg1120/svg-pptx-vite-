import { create } from "fontkit";

const encoder = new TextEncoder();

export async function sha256(value) {
  const bytes = typeof value === "string" ? encoder.encode(value) : value;
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function failure(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/**
 * ブラウザ向けフォントレジストリ
 * specs: [{ family, bytes: Uint8Array | ArrayBuffer, weight?: 400 | 700, style?: 'normal' | 'italic', ... }]
 */
export async function createFontRegistry(specs = []) {
  if (!Array.isArray(specs))
    throw failure("FONT_CONFIG", "fonts must be an array.");
  const entries = new Map();
  const manifest = [];

  for (const spec of specs) {
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      throw failure("FONT_CONFIG", "Each font must be an object.");
    }
    const allowedKeys = [
      "family",
      "bytes",
      "weight",
      "style",
      "sha256",
      "baselineShiftEm",
      "baselineShiftPt",
      "characterSpacingEm",
      "advanceQuantumPt",
      "advanceCorrection",
      "calibrationId",
    ];
    for (const key of Object.keys(spec)) {
      if (!allowedKeys.includes(key))
        throw failure("FONT_CONFIG", `Unknown font option: ${key}`);
    }

    const { family, weight = 400, style = "normal" } = spec ?? {};
    const rawBytes =
      spec.bytes instanceof ArrayBuffer
        ? new Uint8Array(spec.bytes)
        : spec.bytes;

    if (
      typeof family !== "string" ||
      !family.trim() ||
      !(rawBytes instanceof Uint8Array) ||
      rawBytes.byteLength === 0 ||
      ![400, 700].includes(weight) ||
      !["normal", "italic"].includes(style)
    ) {
      throw failure(
        "FONT_CONFIG",
        "Each font requires family, bytes (Uint8Array/ArrayBuffer), weight (400 or 700), and style (normal or italic).",
      );
    }

    const key = `${family.toLowerCase()}|${weight}|${style}`;
    if (entries.has(key))
      throw failure(
        "FONT_DUPLICATE",
        `Duplicate font face: ${family}, ${weight}, ${style}.`,
      );

    const baselineShiftEm = spec.baselineShiftEm ?? 0;
    if (!Number.isFinite(baselineShiftEm) || Math.abs(baselineShiftEm) > 1) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "baselineShiftEm must be a finite number between -1 and 1.",
      );
    }
    const baselineShiftPt = spec.baselineShiftPt ?? 0;
    if (!Number.isFinite(baselineShiftPt) || Math.abs(baselineShiftPt) > 100) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "baselineShiftPt must be a finite number between -100 and 100.",
      );
    }
    const characterSpacingEm = spec.characterSpacingEm ?? 0;
    if (
      !Number.isFinite(characterSpacingEm) ||
      Math.abs(characterSpacingEm) > 1
    ) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "characterSpacingEm must be a finite number between -1 and 1.",
      );
    }
    const advanceQuantumPt = spec.advanceQuantumPt ?? 0;
    if (
      !Number.isFinite(advanceQuantumPt) ||
      advanceQuantumPt < 0 ||
      advanceQuantumPt > 1
    ) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "advanceQuantumPt must be a finite number between 0 (disabled) and 1.",
      );
    }
    const advanceCorrection = spec.advanceCorrection ?? "signed";
    if (
      !["signed", "expand-only"].includes(advanceCorrection) ||
      (spec.advanceCorrection !== undefined && advanceQuantumPt === 0)
    ) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "advanceCorrection must be signed or expand-only and requires a nonzero advanceQuantumPt.",
      );
    }
    if (characterSpacingEm !== 0 && advanceQuantumPt !== 0) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "Choose characterSpacingEm or advanceQuantumPt, not both.",
      );
    }
    if (
      spec.calibrationId !== undefined &&
      (typeof spec.calibrationId !== "string" || !spec.calibrationId.trim())
    ) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "calibrationId must be a nonempty renderer/profile identifier.",
      );
    }
    if (
      (baselineShiftEm !== 0 ||
        baselineShiftPt !== 0 ||
        characterSpacingEm !== 0 ||
        advanceQuantumPt !== 0) &&
      (!spec.calibrationId ||
        typeof spec.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(spec.sha256))
    ) {
      throw failure(
        "FONT_CALIBRATION_CONFIG",
        "Nonzero text calibration requires an exact font sha256 and a calibrationId.",
      );
    }

    const hash = await sha256(rawBytes);
    if (spec.sha256 !== undefined && spec.sha256 !== hash) {
      throw failure(
        "FONT_HASH_MISMATCH",
        `Font checksum differs: ${family}. Expected ${spec.sha256}, got ${hash}.`,
      );
    }

    const view = new DataView(
      rawBytes.buffer,
      rawBytes.byteOffset,
      rawBytes.byteLength,
    );
    const sig = rawBytes.byteLength >= 4 ? view.getUint32(0, false) : 0;
    const isTtf = sig === 0x00010000;
    const isOtf = sig === 0x4f54544f; // 'OTTO'
    if (!isTtf && !isOtf) {
      throw failure(
        "FONT_FORMAT",
        `${family}: provide a standalone static TTF or OTF file.`,
      );
    }

    // fontkit は Buffer を期待するため変換（vite-plugin-node-polyfills の Buffer を利用）
    const font = create(Buffer.from(rawBytes));
    if (!font || font.fonts || !font.unitsPerEm) {
      throw failure(
        "FONT_COLLECTION",
        "Use a standalone static TTF/OTF face, not a font collection.",
      );
    }
    if (Object.keys(font.variationAxes ?? {}).length) {
      throw failure(
        "FONT_VARIABLE",
        `Variable font ${family} is unsupported. Provide a static instance.`,
      );
    }
    if (font.familyName.toLowerCase() !== family.toLowerCase()) {
      throw failure(
        "FONT_FAMILY_MISMATCH",
        `Configured family '${family}' differs from file family '${font.familyName}'.`,
      );
    }

    const actualWeight = font["OS/2"]?.usWeightClass;
    const actualItalic = Boolean(
      font.italicAngle ||
      font.head?.macStyle?.italic ||
      font["OS/2"]?.fsSelection?.italic,
    );
    if (!Number.isInteger(actualWeight) || actualWeight !== weight) {
      throw failure(
        "FONT_WEIGHT_MISMATCH",
        `${family}: configured weight ${weight}, file weight ${actualWeight ?? "unknown"}.`,
      );
    }
    if (actualItalic !== (style === "italic")) {
      throw failure(
        "FONT_STYLE_MISMATCH",
        `${family}: configured style does not match the font file.`,
      );
    }

    // ブラウザの document.fonts に動的に登録して SVG プレビューの描画を一致させる
    if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
      const face = new FontFace(font.familyName, rawBytes, {
        weight: String(weight),
        style,
      });
      await face.load();
      document.fonts.add(face);
    }

    const id = `font-${hash.slice(0, 16)}`;
    entries.set(key, {
      font,
      id,
      baselineShiftEm,
      baselineShiftPt,
      characterSpacingEm,
      advanceQuantumPt,
      advanceCorrection,
    });
    manifest.push({
      id,
      family: font.familyName,
      postscriptName: font.postscriptName,
      weight,
      style,
      sha256: hash,
      ...(spec.calibrationId
        ? {
            calibrationId: spec.calibrationId,
            baselineShiftEm,
            baselineShiftPt,
            characterSpacingEm,
            advanceQuantumPt,
            advanceCorrection,
          }
        : {}),
    });
  }

  return {
    manifest: manifest.sort((a, b) =>
      `${a.family}|${a.weight}|${a.style}`.localeCompare(
        `${b.family}|${b.weight}|${b.style}`,
        "en",
      ),
    ),
    resolveText({
      text,
      fontFamily,
      fontSize,
      fontWeight = 400,
      fontStyle = "normal",
    }) {
      const family = fontFamily?.trim().replace(/^(['"])(.*)\1$/, "$2");
      const weight =
        fontWeight === "normal"
          ? 400
          : fontWeight === "bold"
            ? 700
            : Number(fontWeight);
      if (
        typeof text !== "string" ||
        !Number.isFinite(fontSize) ||
        fontSize <= 0
      ) {
        throw failure(
          "TEXT_METRICS",
          "Text and positive fontSize are required.",
        );
      }
      const entry = entries.get(
        `${family?.toLowerCase()}|${weight}|${fontStyle}`,
      );
      if (!entry) {
        throw failure(
          "FONT_NOT_REGISTERED",
          `Register an exact font face for '${fontFamily}' (${weight}, ${fontStyle}). Font fallback is disabled.`,
        );
      }
      if (
        /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1eeff}\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(
          text,
        )
      ) {
        throw failure(
          "TEXT_BIDI_UNSUPPORTED",
          "Bidirectional/RTL text is not supported in this release.",
        );
      }
      for (const character of text) {
        if (!entry.font.hasGlyphForCodePoint(character.codePointAt(0))) {
          throw failure(
            "FONT_MISSING_GLYPH",
            `${family} is missing U+${character.codePointAt(0).toString(16).toUpperCase()}.`,
          );
        }
      }

      const run = entry.font.layout(text);
      const scale = fontSize / entry.font.unitsPerEm;
      const totalAdvance = run.positions?.length
        ? run.positions.reduce(
            (sum, p, i) =>
              sum + (p?.xAdvance ?? run.glyphs?.[i]?.advanceWidth ?? 0),
            0,
          )
        : (run.glyphs ?? []).reduce(
            (sum, g) => sum + (g?.advanceWidth ?? 0),
            0,
          );

      return {
        width: totalAdvance * scale,
        ascent: entry.font.ascent * scale,
        descent: Math.abs(entry.font.descent) * scale,
        fontId: entry.id,
        ...(entry.baselineShiftEm
          ? { baselineShift: fontSize * entry.baselineShiftEm }
          : {}),
        ...(entry.baselineShiftPt
          ? { baselineShiftPt: entry.baselineShiftPt }
          : {}),
        ...(entry.characterSpacingEm
          ? { characterSpacing: fontSize * entry.characterSpacingEm }
          : {}),
        ...(entry.advanceQuantumPt
          ? {
              advanceCalibration: {
                quantumPt: entry.advanceQuantumPt,
                mode: entry.advanceCorrection,
                glyphAdvances: (run.positions ?? run.glyphs ?? []).map(
                  (p, i) =>
                    (p?.xAdvance ?? run.glyphs?.[i]?.advanceWidth ?? 0) * scale,
                ),
              },
            }
          : {}),
      };
    },
  };
}
