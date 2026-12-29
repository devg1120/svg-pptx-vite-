import { createFontRegistry, sha256 } from "./fonts.js";
import { normalizeSvg } from "./normalize.js";
import { validatePptxScene } from "./pptx.js";

const MAX_DOCUMENT_BYTES = 25_000_000;
const MAX_SOURCE_BYTES = 5_000_000;
const MAX_HISTORY = 50;
const MAX_CHANGES = 1000;
const MAX_OPERATIONS = 200;
const MAX_NODES = 20_000;
const MAX_COMMANDS = 200_000;
const MAX_COORDINATES = 1_000_000;
const MAX_NUMBER = 1e9;
const METRICS = [
  "width",
  "ascent",
  "descent",
  "fontId",
  "baselineShift",
  "baselineShiftPt",
  "characterSpacing",
  "advanceCalibration",
];
const PAINT = ["color", "opacity"];
const STROKE = [...PAINT, "width", "linecap", "linejoin", "miterlimit", "dash"];
const SHADOW = [...PAINT, "blur", "distance", "angle"];
const TEXT_CHANGES = [
  "text",
  "fontSize",
  "fontFamily",
  "fontWeight",
  "fontStyle",
  "anchor",
];
const SNAPSHOT = ["sourceSvg", "sourceSha256", "scene"];

const encoder = new TextEncoder();
const byteLength = (str) => encoder.encode(str).byteLength;

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.hasOwn(b, key) || !deepEqual(a[key], b[key])) return false;
  }
  return true;
}

export class EditorError extends Error {
  constructor(code, message, diagnostics) {
    super(message);
    this.name = "EditorError";
    this.code = code;
    if (diagnostics) this.diagnostics = diagnostics;
  }
}

function fail(code, message) {
  throw new EditorError(code, message);
}

function object(value, name, allowed, required = allowed) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  ) {
    fail("INVALID_DOCUMENT", `${name} must be a plain object.`);
  }
  for (const key of Object.keys(value))
    if (!allowed.includes(key))
      fail("UNKNOWN_FIELD", `Unknown ${name} field: ${key}.`);
  for (const key of required)
    if (!Object.hasOwn(value, key))
      fail("INVALID_DOCUMENT", `${name}.${key} is required.`);
}

function number(value, name, min = -MAX_NUMBER, max = MAX_NUMBER) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    fail(
      "INVALID_NUMBER",
      `${name} must be finite and between ${min} and ${max}.`,
    );
  }
}

function positive(value, name) {
  number(value, name, 0);
  if (value === 0) fail("INVALID_NUMBER", `${name} must be greater than zero.`);
}

function string(value, name, max = 100_000) {
  if (typeof value !== "string" || !value.length || value.length > max) {
    fail(
      "INVALID_DOCUMENT",
      `${name} must be a nonempty string of at most ${max} characters.`,
    );
  }
  for (const c of value) {
    const n = c.codePointAt(0);
    if (!(
      n === 9 ||
      n === 10 ||
      n === 13 ||
      (n >= 32 && n <= 0xd7ff) ||
      (n >= 0xe000 && n <= 0xfffd) ||
      (n >= 0x10000 && n <= 0x10ffff)
    )) {
      fail("INVALID_DOCUMENT", `${name} contains an invalid XML character.`);
    }
  }
}

function enumValue(value, choices, name) {
  if (!choices.includes(value))
    fail("INVALID_DOCUMENT", `${name} must be ${choices.join(" or ")}.`);
}

function revision(value, name = "revision") {
  if (!Number.isSafeInteger(value) || value < 0)
    fail("INVALID_REVISION", `${name} must be a nonnegative safe integer.`);
}

function cloneJson(value) {
  let items = 0,
    bytes = 0;
  const ancestors = new Set();
  function visit(item, depth) {
    if (++items > 2_000_000 || depth > 32 || bytes > MAX_DOCUMENT_BYTES)
      fail(
        "INPUT_LIMIT",
        "Editor JSON exceeds its size, item or nesting limit.",
      );
    if (item === null || typeof item === "boolean") {
      bytes += 5;
      return item;
    }
    if (typeof item === "number") {
      if (!Number.isFinite(item))
        fail("INVALID_NUMBER", "Editor JSON numbers must be finite.");
      bytes += String(item).length + 1;
      return item;
    }
    if (typeof item === "string") {
      bytes += byteLength(item) + 3;
      return item;
    }
    if (!item || typeof item !== "object")
      fail(
        "INVALID_DOCUMENT",
        "Editor documents must contain only JSON values.",
      );
    if (ancestors.has(item))
      fail("INVALID_DOCUMENT", "Editor documents cannot contain cycles.");
    const array = Array.isArray(item);
    if (
      array
        ? Object.getPrototypeOf(item) !== Array.prototype
        : ![Object.prototype, null].includes(Object.getPrototypeOf(item))
    ) {
      fail(
        "INVALID_DOCUMENT",
        "Editor documents require plain JSON objects and arrays.",
      );
    }
    if (Reflect.ownKeys(item).some((key) => typeof key === "symbol"))
      fail("INVALID_DOCUMENT", "Editor JSON cannot contain symbol keys.");
    ancestors.add(item);
    const result = array ? [] : {};
    const descriptors = Object.getOwnPropertyDescriptors(item);
    if (
      array &&
      (item.length > 1_000_000 ||
        Object.keys(descriptors).length !== item.length + 1)
    ) {
      fail("INPUT_LIMIT", "Editor JSON arrays must be dense and bounded.");
    }
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (array && key === "length") continue;
      if (
        !descriptor.enumerable ||
        !Object.hasOwn(descriptor, "value") ||
        (array && !/^(0|[1-9]\d*)$/.test(key))
      ) {
        fail(
          "INVALID_DOCUMENT",
          "Editor JSON cannot contain accessors or custom array properties.",
        );
      }
      bytes += byteLength(key) + 4;
      Object.defineProperty(result, key, {
        value: visit(descriptor.value, depth + 1),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    ancestors.delete(item);
    return result;
  }
  const result = visit(value, 0);
  if (byteLength(JSON.stringify(result)) > MAX_DOCUMENT_BYTES)
    fail(
      "INPUT_LIMIT",
      `Editor documents are limited to ${MAX_DOCUMENT_BYTES} bytes.`,
    );
  return result;
}

function optionsCheck(options) {
  object(options, "options", ["fonts", "slideWidthInches", "title"], []);
  if (options.slideWidthInches !== undefined) {
    positive(options.slideWidthInches, "slideWidthInches");
    number(options.slideWidthInches, "slideWidthInches", 0, 56);
  }
  if (options.title !== undefined && typeof options.title !== "string")
    fail("INVALID_DOCUMENT", "options.title must be a string.");
}

function paint(value, name, stroke = false) {
  if (value === null) return;
  object(
    value,
    name,
    stroke ? STROKE : PAINT,
    stroke ? STROKE.filter((key) => key !== "dash") : PAINT,
  );
  if (typeof value.color !== "string" || !/^[0-9a-fA-F]{6}$/.test(value.color))
    fail(
      "INVALID_DOCUMENT",
      `${name}.color must contain six hexadecimal digits.`,
    );
  number(value.opacity, `${name}.opacity`, 0, 1);
  if (stroke) {
    number(value.width, `${name}.width`, 0);
    number(value.miterlimit, `${name}.miterlimit`, 1);
    enumValue(value.linecap, ["butt", "round", "square"], `${name}.linecap`);
    enumValue(value.linejoin, ["miter", "round", "bevel"], `${name}.linejoin`);
    if (Object.hasOwn(value, "dash")) {
      if (
        !Array.isArray(value.dash) ||
        !value.dash.length ||
        value.dash.length > 1000
      )
        fail("INVALID_DOCUMENT", `${name}.dash requires 1–1000 numbers.`);
      for (const segment of value.dash) positive(segment, `${name}.dash`);
      if (!value.dash.some((segment) => segment > 0))
        fail("INVALID_DOCUMENT", `${name}.dash cannot be all zero.`);
    }
  }
}

function shadow(value, name) {
  if (value === null || value === undefined) return;
  object(value, name, SHADOW);
  if (typeof value.color !== "string" || !/^[0-9a-fA-F]{6}$/.test(value.color))
    fail(`${name}.color must contain six hexadecimal digits.`);
  number(value.opacity, `${name}.opacity`, 0, 1);
  number(value.blur, `${name}.blur`, 0, 100);
  number(value.distance, `${name}.distance`, 0, 200);
  number(value.angle, `${name}.angle`, 0, 360);
}

function textFields(value, partial = false) {
  const has = (key) => !partial || Object.hasOwn(value, key);
  if (has("text")) {
    string(value.text, "text");
    if (/[\r\n\t\u2028\u2029]/u.test(value.text))
      fail(
        "UNSUPPORTED_MULTILINE_TEXT",
        "Editable text must be a nonempty single line with normalized whitespace.",
      );
  }
  if (has("fontSize")) positive(value.fontSize, "fontSize");
  if (has("fontFamily")) {
    string(value.fontFamily, "fontFamily", 256);
    if (
      value.fontFamily.trim() !== value.fontFamily ||
      /[,"'\\\r\n\t]/u.test(value.fontFamily)
    )
      fail(
        "INVALID_DOCUMENT",
        "fontFamily must be one explicit, unquoted family name.",
      );
  }
  if (has("fontWeight")) enumValue(value.fontWeight, [400, 700], "fontWeight");
  if (has("fontStyle"))
    enumValue(value.fontStyle, ["normal", "italic"], "fontStyle");
  if (has("anchor"))
    enumValue(value.anchor, ["start", "middle", "end"], "anchor");
}

function metricsOf(node, registry) {
  const raw = registry.resolveText(node);
  return {
    width: raw.width,
    ascent: raw.ascent,
    descent: raw.descent,
    fontId: raw.fontId,
    ...(raw.baselineShift ? { baselineShift: raw.baselineShift } : {}),
    ...(raw.baselineShiftPt ? { baselineShiftPt: raw.baselineShiftPt } : {}),
    ...(raw.characterSpacing ? { characterSpacing: raw.characterSpacing } : {}),
    ...(raw.advanceCalibration
      ? {
          advanceCalibration: {
            quantumPt: raw.advanceCalibration.quantumPt,
            glyphAdvances: [...raw.advanceCalibration.glyphAdvances],
            ...(raw.advanceCalibration.mode !== undefined
              ? { mode: raw.advanceCalibration.mode }
              : {}),
          },
        }
      : {}),
  };
}

function sceneCheck(scene, registry, options, refresh = false) {
  object(scene, "scene", ["width", "height", "nodes"]);
  positive(scene.width, "scene.width");
  positive(scene.height, "scene.height");
  if (!Array.isArray(scene.nodes) || scene.nodes.length > MAX_NODES)
    fail(
      "INPUT_LIMIT",
      `A scene requires an array of at most ${MAX_NODES} nodes.`,
    );
  const ids = new Set();
  let commands = 0,
    coordinates = 0;
  for (const node of scene.nodes) {
    const text = node?.kind === "text";
    /*
    const required = text
      ? [
          "kind",
          "id",
          ...TEXT_CHANGES,
          "x",
          "y",
          "width",
          "ascent",
          "descent",
          "fontId",
          "fill",
        ]
      : ["kind", "id", "commands", "fill", "stroke"];
    object(
      node,
      "node",
      text
        ? [...required, ...METRICS.filter((key) => !required.includes(key))]
        : required,
      required,
    );
*/
    const baseFields = text
      ? [
          "kind",
          "id",
          ...TEXT_CHANGES,
          "x",
          "y",
          "width",
          "ascent",
          "descent",
          "fontId",
          "fill",
        ]
      : ["kind", "id", "commands", "fill", "stroke"];
    object(
      node,
      "node",
      text
        ? [...baseFields, ...METRICS.filter((key) => !baseFields.includes(key))]
        : [...baseFields, "shadow"],
      baseFields,
    );

    enumValue(node.kind, ["path", "text"], "node.kind");
    string(node.id, "node.id", 1024);
    if (/\s/u.test(node.id))
      fail("INVALID_DOCUMENT", "Node IDs cannot contain whitespace.");
    if (ids.has(node.id))
      fail("DUPLICATE_ID", `Duplicate node ID: ${node.id}.`);
    ids.add(node.id);
    paint(node.fill, `${node.id}.fill`);
    if (node.fill && node.fill.color !== node.fill.color.toUpperCase())
      fail(
        "INVALID_DOCUMENT",
        "Scene paint colors must use canonical uppercase hex.",
      );
    if (!text) {
      paint(node.stroke, `${node.id}.stroke`, true);
      if (node.stroke?.color !== node.stroke?.color.toUpperCase())
        fail(
          "INVALID_DOCUMENT",
          "Scene stroke colors must use canonical uppercase hex.",
        );
      if (node.stroke?.dash?.length % 2)
        fail(
          "INVALID_DOCUMENT",
          "Scene dash arrays must be canonical even-length arrays.",
        );
      if (!Array.isArray(node.commands) || node.commands[0]?.[0] !== "M")
        fail(
          "INVALID_DOCUMENT",
          `${node.id}: path commands must begin with M.`,
        );
      if (Object.hasOwn(node, "shadow")) {
        shadow(node.shadow, `${node.id}.shadow`);
      }

      for (const command of node.commands) {
        if (
          !Array.isArray(command) ||
          typeof command[0] !== "string" ||
          { M: 3, L: 3, C: 7, Q: 5, Z: 1 }[command[0]] !== command.length
        ) {
          fail("INVALID_DOCUMENT", `${node.id}: invalid path command.`);
        }
        commands++;
        coordinates += command.length - 1;
        if (commands > MAX_COMMANDS || coordinates > MAX_COORDINATES)
          fail(
            "INPUT_LIMIT",
            "Scene exceeds its path command or coordinate budget.",
          );
        for (let i = 1; i < command.length; i++)
          number(command[i], `${node.id} coordinate`);
      }
      continue;
    }
    textFields(node);
    if (node.fill === null)
      fail(
        "UNSUPPORTED_TEXT_PAINT",
        "Native text needs a fill paint; use opacity 0 to retain invisible editable text.",
      );
    for (const key of ["x", "y"]) number(node[key], `${node.id}.${key}`);
    for (const key of ["width", "ascent", "descent"])
      number(node[key], `${node.id}.${key}`, 0);
    string(node.fontId, `${node.id}.fontId`, 1024);
    for (const key of ["baselineShift", "characterSpacing"])
      if (Object.hasOwn(node, key)) number(node[key], `${node.id}.${key}`);
    if (Object.hasOwn(node, "baselineShiftPt"))
      number(node.baselineShiftPt, `${node.id}.baselineShiftPt`, -100, 100);
    if (Object.hasOwn(node, "advanceCalibration")) {
      const calibration = node.advanceCalibration;
      object(
        calibration,
        "advanceCalibration",
        ["quantumPt", "glyphAdvances", "mode"],
        ["quantumPt", "glyphAdvances"],
      );
      positive(calibration.quantumPt, "advanceCalibration.quantumPt");
      number(calibration.quantumPt, "advanceCalibration.quantumPt", 0, 1);
      if (Object.hasOwn(calibration, "mode"))
        enumValue(
          calibration.mode,
          ["signed", "expand-only"],
          "advanceCalibration.mode",
        );
      if (
        !Array.isArray(calibration.glyphAdvances) ||
        !calibration.glyphAdvances.length ||
        calibration.glyphAdvances.length > 100_000
      ) {
        fail(
          "INVALID_DOCUMENT",
          "advanceCalibration requires a bounded, nonempty glyphAdvances array.",
        );
      }
      for (const advance of calibration.glyphAdvances)
        number(advance, "glyph advance");
    }
    const measured = metricsOf(node, registry);
    for (const key of ["width", "ascent", "descent"])
      number(measured[key], `${node.id}.${key}`, 0);
    if (measured.ascent + measured.descent <= 0)
      fail("INVALID_FONT_METRICS", "Measured text height must be positive.");
    for (const key of ["baselineShift", "characterSpacing"])
      if (Object.hasOwn(measured, key))
        number(measured[key], `${node.id}.${key}`);
    if (measured.advanceCalibration)
      for (const advance of measured.advanceCalibration.glyphAdvances)
        number(advance, "glyph advance");
    if (refresh) {
      for (const key of METRICS) delete node[key];
      Object.assign(node, measured);
    } else {
      const stored = Object.fromEntries(
        METRICS.filter((key) => Object.hasOwn(node, key)).map((key) => [
          key,
          node[key],
        ]),
      );
      if (!deepEqual(stored, measured))
        fail(
          "FONT_METRICS_MISMATCH",
          `${node.id}: stored metrics do not match the supplied pinned font and calibration profile.`,
        );
    }
  }
  try {
    validatePptxScene(scene, {
      slideWidthInches: options.slideWidthInches,
      title: options.title,
    });
  } catch (error) {
    throw new EditorError("PPTX_REPRESENTATION", error.message);
  }
}

const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

function authoredSvg(scene) {
  const body = scene.nodes
    .map((node) => {
      const fill = node.fill
        ? `fill="#${node.fill.color}" fill-opacity="${node.fill.opacity}"`
        : 'fill="none"';
      if (node.kind === "path") {
        const s = node.stroke;
        const stroke = s
          ? ` stroke="#${s.color}" stroke-opacity="${s.opacity}" stroke-width="${s.width}" stroke-linecap="${s.linecap}" stroke-linejoin="${s.linejoin}" stroke-miterlimit="${s.miterlimit}"${s.dash ? ` stroke-dasharray="${s.dash.join(" ")}"` : ""}`
          : "";
        return `<path id="${escape(node.id)}" d="${node.commands.map((command) => command.join(" ")).join(" ")}" ${fill}${stroke}/>`;
      }
      return `<text id="${escape(node.id)}" x="${node.x}" y="${node.y}" font-family="${escape(node.fontFamily)}" font-size="${node.fontSize}" font-weight="${node.fontWeight}" font-style="${node.fontStyle}" text-anchor="${node.anchor}" xml:space="preserve" ${fill}>${escape(node.text)}</text>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}">\n${body}\n</svg>\n`;
}

async function snapshot(scene) {
  const sourceSvg = authoredSvg(scene);
  if (byteLength(sourceSvg) > MAX_SOURCE_BYTES)
    fail("INPUT_LIMIT", `Authored SVG exceeds ${MAX_SOURCE_BYTES} bytes.`);
  return { sourceSvg, sourceSha256: await sha256(sourceSvg), scene };
}

async function snapshotCheck(value, registry, options) {
  object(value, "snapshot", SNAPSHOT);
  if (
    typeof value.sourceSvg !== "string" ||
    byteLength(value.sourceSvg) > MAX_SOURCE_BYTES
  )
    fail("INPUT_LIMIT", "Invalid or oversized editor source SVG.");
  if (
    typeof value.sourceSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.sourceSha256) ||
    (await sha256(value.sourceSvg)) !== value.sourceSha256
  ) {
    fail(
      "SOURCE_HASH_MISMATCH",
      "Editor sourceSvg does not match sourceSha256.",
    );
  }
  sceneCheck(value.scene, registry, options);
  if (authoredSvg(value.scene) !== value.sourceSvg)
    fail(
      "SOURCE_SCENE_MISMATCH",
      "Editor sourceSvg must be the canonical authored SVG of its scene.",
    );
}

function idsCheck(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_NODES)
    fail("INVALID_OPERATION", "ids must be a nonempty, bounded array.");
  for (const id of ids) string(id, "id", 1024);
  if (new Set(ids).size !== ids.length)
    fail("INVALID_OPERATION", "Operation IDs must be unique.");
}

function operationsCheck(operations) {
  if (
    !Array.isArray(operations) ||
    !operations.length ||
    operations.length > MAX_OPERATIONS
  )
    fail(
      "INVALID_OPERATION",
      `A transaction requires 1–${MAX_OPERATIONS} operations.`,
    );
  const keys = {
    translate: ["type", "ids", "dx", "dy"],
    scale: ["type", "ids", "originX", "originY", "scale"],
    scaleXY: ["type", "ids", "originX", "originY", "scaleX", "scaleY"],
    rotate: ["type", "ids", "originX", "originY", "angle"],
    setCommands: ["type", "id", "commands"],
    update: ["type", "id", "changes"],
    reorder: ["type", "ids", "placement"],
    delete: ["type", "ids"],
  };

  for (const operation of operations) {
    if (
      typeof operation?.type !== "string" ||
      !Object.hasOwn(keys, operation.type)
    )
      fail(
        "INVALID_OPERATION",
        "operation.type must name a supported editor operation.",
      );
    object(operation, "operation", keys[operation.type]);
    //if (operation.type !== "update") idsCheck(operation.ids);
    if (operation.type !== "update" && operation.type !== "setCommands") {
      idsCheck(operation.ids);
    }

    if (operation.type === "translate") {
      number(operation.dx, "dx");
      number(operation.dy, "dy");
    }
    if (operation.type === "scale") {
      number(operation.originX, "originX");
      number(operation.originY, "originY");
      positive(operation.scale, "scale");
    }
    if (operation.type === "scaleXY") {
      number(operation.originX, "originX");
      number(operation.originY, "originY");
      positive(operation.scaleX, "scaleX");
      positive(operation.scaleY, "scaleY");
    }

    if (operation.type === "reorder")
      enumValue(operation.placement, ["front", "back"], "placement");
    if (operation.type === "update") {
      string(operation.id, "id", 1024);
      object(
        operation.changes,
        "changes",
        [...TEXT_CHANGES, "fill", "stroke", "shadow"],
        [],
      );
      if (!Object.keys(operation.changes).length)
        fail(
          "INVALID_OPERATION",
          "An update must contain at least one change.",
        );
      textFields(operation.changes, true);
      if (Object.hasOwn(operation.changes, "fill"))
        paint(operation.changes.fill, "changes.fill");
      if (Object.hasOwn(operation.changes, "stroke"))
        paint(operation.changes.stroke, "changes.stroke", true);
      if (Object.hasOwn(operation.changes, "shadow"))
        shadow(operation.changes.shadow, "changes.shadow");
    }
    if (operation.type === "rotate") {
      number(operation.originX, "originX");
      number(operation.originY, "originY");
      number(operation.angle, "angle", -36000, 36000);
    }
    if (operation.type === "setCommands") {
      string(operation.id, "id", 1024);
      if (
        !Array.isArray(operation.commands) ||
        operation.commands[0]?.[0] !== "M"
      ) {
        fail(
          "INVALID_OPERATION",
          "setCommands requires commands starting with M.",
        );
      }
      for (const command of operation.commands) {
        if (
          !Array.isArray(command) ||
          typeof command[0] !== "string" ||
          { M: 3, L: 3, C: 7, Q: 5, Z: 1 }[command[0]] !== command.length
        ) {
          fail("INVALID_OPERATION", "Invalid path command in setCommands.");
        }
        for (let i = 1; i < command.length; i++) {
          number(command[i], "command coordinate");
        }
      }
    }
  }
}

async function documentCheck(document, registry, options) {
  object(document, "document", [
    "schemaVersion",
    "revision",
    ...SNAPSHOT,
    "history",
    "changes",
  ]);
  if (document.schemaVersion !== 1)
    fail(
      "UNSUPPORTED_SCHEMA",
      "Only editor document schemaVersion 1 is supported.",
    );
  revision(document.revision);
  await snapshotCheck(
    Object.fromEntries(SNAPSHOT.map((key) => [key, document[key]])),
    registry,
    options,
  );
  object(document.history, "history", ["past", "future"]);
  const { past, future } = document.history;
  if (
    !Array.isArray(past) ||
    !Array.isArray(future) ||
    past.length + future.length > MAX_HISTORY
  ) {
    fail(
      "INVALID_HISTORY",
      `History must contain at most ${MAX_HISTORY} snapshots total.`,
    );
  }
  if (past.length + future.length > document.revision)
    fail(
      "INVALID_HISTORY",
      "History cannot contain more snapshots than elapsed revisions.",
    );
  for (const item of [...past, ...future]) {
    await snapshotCheck(item, registry, options);
  }
  if (
    !Array.isArray(document.changes) ||
    document.changes.length !== Math.min(document.revision, MAX_CHANGES)
  ) {
    fail(
      "INVALID_HISTORY",
      "The audit log must retain the last 1000 revisions (or every revision for shorter histories).",
    );
  }
  for (let i = 0; i < document.changes.length; i++) {
    const item = document.changes[i];
    object(
      item,
      "change",
      ["revision", "actor", "action", "operations"],
      ["revision", "actor", "action"],
    );
    if (item.revision !== document.revision - document.changes.length + i + 1)
      fail(
        "INVALID_HISTORY",
        "Audit revision numbers must be consecutive and end at document.revision.",
      );
    string(item.actor, "actor", 128);
    enumValue(item.action, ["apply", "undo", "redo", "replace"], "action");
    if (item.action === "apply") operationsCheck(item.operations);
    else if (Object.hasOwn(item, "operations"))
      fail(
        "INVALID_HISTORY",
        "Only apply audit entries may contain operations.",
      );
  }
  if (document.revision === 0 && past.length + future.length)
    fail(
      "INVALID_HISTORY",
      "A new document cannot contain undo or redo snapshots.",
    );
  const last = document.changes.at(-1)?.action;
  if (
    (last === "undo" && !future.length) ||
    (last === "redo" && !past.length) ||
    (["apply", "replace"].includes(last) && (!past.length || future.length))
  ) {
    fail(
      "INVALID_HISTORY",
      "Undo and redo history is inconsistent with the latest action.",
    );
  }
}

async function context(options) {
  optionsCheck(options);
  const registry = await createFontRegistry(options.fonts ?? []);
  const cache = new Map();
  return {
    ...registry,
    resolveText(node) {
      const request = Object.fromEntries(
        ["text", "fontFamily", "fontSize", "fontWeight", "fontStyle"].map(
          (key) => [key, node[key]],
        ),
      );
      const key = JSON.stringify(request);
      if (!cache.has(key)) cache.set(key, registry.resolveText(request));
      return cache.get(key);
    },
  };
}

async function load(value, options) {
  const document = cloneJson(value);
  const registry = await context(options);
  await documentCheck(document, registry, options);
  return { document, registry };
}

function requestCheck(document, value, apply = false) {
  const request = cloneJson(value);
  object(
    request,
    "request",
    apply ? ["baseRevision", "actor", "operations"] : ["baseRevision", "actor"],
    apply ? ["baseRevision", "operations"] : ["baseRevision"],
  );
  revision(request.baseRevision, "baseRevision");
  if (request.baseRevision !== document.revision)
    fail(
      "REVISION_CONFLICT",
      `Expected revision ${document.revision}; received ${request.baseRevision}.`,
    );
  const actor = Object.hasOwn(request, "actor") ? request.actor : "human";
  string(actor, "actor", 128);
  if (apply) operationsCheck(request.operations);
  return { ...request, actor };
}

function currentSnapshot(document) {
  return Object.fromEntries(SNAPSHOT.map((key) => [key, document[key]]));
}

async function finish(document, scene, history, entry) {
  if (document.revision === Number.MAX_SAFE_INTEGER)
    fail("REVISION_LIMIT", "The document revision limit has been reached.");
  const next = {
    schemaVersion: 1,
    revision: document.revision + 1,
    ...(await snapshot(scene)),
    history,
    changes: [
      ...document.changes,
      { revision: document.revision + 1, ...entry },
    ].slice(-MAX_CHANGES),
  };
  while (
    byteLength(JSON.stringify(next)) > MAX_DOCUMENT_BYTES &&
    next.history.past.length > 1
  ) {
    next.history.past.shift();
  }
  if (byteLength(JSON.stringify(next)) > MAX_DOCUMENT_BYTES) {
    fail(
      "INPUT_LIMIT",
      `Editor document exceeds ${MAX_DOCUMENT_BYTES} bytes; this transaction cannot be retained safely.`,
    );
  }
  return cloneJson(next);
}

/** Import a supported SVG as an independently editable, portable document. */
export async function createEditorDocument(svg, options = {}) {
  if (typeof svg !== "string")
    fail("INVALID_DOCUMENT", "SVG input must be a string.");
  if (byteLength(svg) > MAX_SOURCE_BYTES)
    fail("INPUT_LIMIT", `SVG input exceeds ${MAX_SOURCE_BYTES} bytes.`);
  const registry = await context(options);
  const { scene, diagnostics } = normalizeSvg(svg, {
    resolveText: registry.resolveText,
    preserveInvisible: true,
  });
  const errors = diagnostics.filter((item) => item.severity === "error");
  if (errors.length)
    throw new EditorError(
      errors[0].code,
      errors.map((item) => `${item.code}: ${item.message}`).join("\n"),
      diagnostics,
    );
  sceneCheck(scene, registry, options);
  return cloneJson({
    schemaVersion: 1,
    revision: 0,
    ...(await snapshot(scene)),
    history: { past: [], future: [] },
    changes: [],
  });
}

/** Validate serialized input against its canonical source and current font files. */
export async function validateEditorDocument(value, options = {}) {
  return (await load(value, options)).document;
}

/** Apply the whole transaction or reject without changing the caller's document. */
export async function applyEditorEdits(value, request, options = {}) {
  const { document, registry } = await load(value, options);
  const edit = requestCheck(document, request, true);
  const scene = cloneJson(document.scene);
  for (const operation of edit.operations) {
    const isSingleTarget =
      operation.type === "update" || operation.type === "setCommands";
    const ids = new Set(isSingleTarget ? [operation.id] : operation.ids);
    const selected = scene.nodes.filter((node) => ids.has(node.id));
    if (selected.length !== ids.size) {
      fail(
        "UNKNOWN_ID",
        `Operation refers to unknown node IDs: ${[...ids].filter((id) => !selected.some((node) => node.id === id)).join(", ")}.`,
      );
    }
    if (operation.type === "delete") {
      scene.nodes = scene.nodes.filter((node) => !ids.has(node.id));
      continue;
    }
    if (operation.type === "reorder") {
      const other = scene.nodes.filter((node) => !ids.has(node.id));
      scene.nodes =
        operation.placement === "front"
          ? [...other, ...selected]
          : [...selected, ...other];
      continue;
    }
    for (const node of selected) {
      if (operation.type === "update") {
        if (
          node.kind === "path" &&
          TEXT_CHANGES.some((key) => Object.hasOwn(operation.changes, key))
        )
          fail(
            "INVALID_OPERATION",
            "Text properties can only update text nodes.",
          );
        if (node.kind === "text" && Object.hasOwn(operation.changes, "stroke"))
          fail(
            "UNSUPPORTED_TEXT_STROKE",
            "Native editable text does not support stroke changes.",
          );
        if (node.kind === "text" && Object.hasOwn(operation.changes, "shadow"))
          fail(
            "UNSUPPORTED_TEXT_SHADOW",
            "Native editable text does not support shape shadow changes.",
          );
        Object.assign(node, cloneJson(operation.changes));
        for (const key of ["fill", "stroke", "shadow"])
          if (node[key]) node[key].color = node[key].color.toUpperCase();
        if (node.stroke?.dash?.length % 2)
          node.stroke.dash = [...node.stroke.dash, ...node.stroke.dash];
        continue;
      }
      if (operation.type === "setCommands") {
        if (node.kind !== "path") {
          fail("INVALID_OPERATION", "setCommands can only update path nodes.");
        }
        node.commands = cloneJson(operation.commands);
        continue;
      }

      if (operation.type === "rotate") {
        if (node.kind !== "path") {
          // テキストは回転非対応仕様のためスキップ（複数選択時も図形だけ安全に回転）
          continue;
        }
        const rad = (operation.angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const { originX, originY } = operation;

        node.commands = node.commands.map((command) => {
          if (command[0] === "Z") return ["Z"];
          const next = [command[0]];
          for (let i = 1; i < command.length; i += 2) {
            const dx = command[i] - originX;
            const dy = command[i + 1] - originY;
            next.push(
              originX + dx * cos - dy * sin,
              originY + dx * sin + dy * cos,
            );
          }
          return next;
        });
        continue;
      }

      //const scaling = operation.type === "scale";
      const isUniformScale = operation.type === "scale";
      const isNonUniformScale = operation.type === "scaleXY";
      const scaling = isUniformScale || isNonUniformScale;
      const sx = isUniformScale
        ? operation.scale
        : isNonUniformScale
          ? operation.scaleX
          : 1;
      const sy = isUniformScale
        ? operation.scale
        : isNonUniformScale
          ? operation.scaleY
          : 1;

      const transform = (coordinate, axis) =>
        scaling
          ? operation[`origin${axis}`] +
            (coordinate - operation[`origin${axis}`]) * (axis === "X" ? sx : sy)
          : coordinate + operation[axis === "X" ? "dx" : "dy"];

      if (node.kind === "path") {
        node.commands = node.commands.map((command) =>
          command.map((val, i) =>
            i ? transform(val, i % 2 ? "X" : "Y") : val,
          ),
        );
        if (isUniformScale && node.stroke) {
          node.stroke.width *= operation.scale;
          if (node.stroke.dash)
            node.stroke.dash = node.stroke.dash.map(
              (segment) => segment * operation.scale,
            );
        }
      } else {
        node.x = transform(node.x, "X");
        node.y = transform(node.y, "Y");
        if (scaling) {
          const avgScale = isUniformScale ? operation.scale : (sx + sy) / 2;
          node.fontSize *= avgScale;
        }
      }
    }
    sceneCheck(scene, registry, options, true);
  }
  sceneCheck(scene, registry, options, true);
  return finish(
    document,
    scene,
    {
      past: [...document.history.past, currentSnapshot(document)].slice(
        -MAX_HISTORY,
      ),
      future: [],
    },
    { actor: edit.actor, action: "apply", operations: edit.operations },
  );
}

async function moveHistory(value, request, options, action) {
  const { document, registry } = await load(value, options);
  const edit = requestCheck(document, request);
  const from = action === "undo" ? "past" : "future",
    to = action === "undo" ? "future" : "past";
  if (!document.history[from].length)
    fail(
      action === "undo" ? "NOTHING_TO_UNDO" : "NOTHING_TO_REDO",
      `There is no edit to ${action}.`,
    );
  const restored = document.history[from].at(-1);
  sceneCheck(restored.scene, registry, options, true);
  return finish(
    document,
    restored.scene,
    {
      ...document.history,
      [from]: document.history[from].slice(0, -1),
      [to]: [...document.history[to], currentSnapshot(document)],
    },
    { actor: edit.actor, action },
  );
}

export async function undoEditorEdit(document, request, options = {}) {
  return moveHistory(document, request, options, "undo");
}
export async function redoEditorEdit(document, request, options = {}) {
  return moveHistory(document, request, options, "redo");
}

/** Replace scene content while keeping the current editing session's lineage. */
export async function replaceEditorDocument(
  value,
  replacement,
  request,
  options = {},
) {
  const { document, registry } = await load(value, options);
  const edit = requestCheck(document, request);
  const imported = cloneJson(replacement);
  await documentCheck(imported, registry, options);
  return finish(
    document,
    imported.scene,
    {
      past: [...document.history.past, currentSnapshot(document)].slice(
        -MAX_HISTORY,
      ),
      future: [],
    },
    { actor: edit.actor, action: "replace" },
  );
}

/** Native export keeps full authored coordinates and remeasured editable text. */
export async function exportEditorDocument(value, options = {}) {
  const { document, registry } = await load(value, options);
  sceneCheck(document.scene, registry, options, true);
  const sourceSvg = authoredSvg(document.scene);
  const { exportScene } = await import("./index.js");
  const result = await exportScene(
    document.scene,
    {
      sourceSvg,
      normalizedSvg: sourceSvg,
      fonts: registry.manifest,
      diagnostics: [],
    },
    options,
  );
  result.manifest.editor = {
    schemaVersion: 1,
    revision: document.revision,
    sourceSha256: document.sourceSha256,
  };
  return result;
}
