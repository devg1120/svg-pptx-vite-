import JSZip from "jszip";

const EMU_PER_INCH = 914400;
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const FIXED_DATE = new Date("1980-01-01T00:00:00.000Z");
const MAX_COORDINATE = 27273042316900;

function fail(message) {
  throw new TypeError(`Invalid PPTX input: ${message}`);
}
function number(value, name, { min = -Infinity, positive = false } = {}) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    (positive && value <= 0)
  )
    fail(
      `${name} must be a finite ${positive ? "positive " : ""}number${min !== -Infinity ? ` >= ${min}` : ""}`,
    );
}
function string(value, name, { empty = false } = {}) {
  if (typeof value !== "string" || (!empty && !value.length))
    fail(`${name} must be ${empty ? "a" : "a nonempty"} string`);
  for (const c of value) {
    const n = c.codePointAt(0);
    if (!(
      n === 9 ||
      n === 10 ||
      n === 13 ||
      (n >= 32 && n <= 0xd7ff) ||
      (n >= 0xe000 && n <= 0xfffd) ||
      (n >= 0x10000 && n <= 0x10ffff)
    ))
      fail(`${name} contains an invalid XML character`);
  }
}
function escape(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
function roundWithStableTies(value) {
  const half = Math.round(value * 2) / 2;
  const tolerance = 16 * Number.EPSILON * Math.max(1, Math.abs(value));
  return Math.round(Math.abs(value - half) <= tolerance ? half : value);
}
function paint(value, name) {
  if (
    !value ||
    typeof value !== "object" ||
    typeof value.color !== "string" ||
    !/^[\dA-Fa-f]{6}$/.test(value.color)
  )
    fail(`${name}.color must be six hexadecimal digits`);
  number(value.opacity, `${name}.opacity`, { min: 0 });
  if (value.opacity > 1) fail(`${name}.opacity must be <= 1`);
}
function validate(scene, options) {
  if (!scene || typeof scene !== "object") fail("scene must be an object");
  if (!options || typeof options !== "object" || Array.isArray(options))
    fail("options must be an object");
  for (const key of Object.keys(options))
    if (!["slideWidthInches", "title"].includes(key))
      fail(`unknown option ${key}`);
  number(scene.width, "scene.width", { positive: true });
  number(scene.height, "scene.height", { positive: true });
  if (!Array.isArray(scene.nodes)) fail("scene.nodes must be an array");
  const width =
    options.slideWidthInches === undefined
      ? 13.3333333333
      : options.slideWidthInches;
  const title = options.title === undefined ? "SVG conversion" : options.title;
  number(width, "slideWidthInches", { positive: true });
  string(title, "title", { empty: true });
  const height = (width * scene.height) / scene.width;
  if (!Number.isFinite(height) || width > 56 || height > 56)
    fail("slide dimensions must not exceed 56 inches on either axis");
  if (
    Math.round(width * EMU_PER_INCH) < 1 ||
    Math.round(height * EMU_PER_INCH) < 1
  )
    fail("slide dimensions must be at least one EMU");
  const ids = new Set();
  scene.nodes.forEach((node, i) => {
    if (!node || typeof node !== "object") fail(`node ${i} must be an object`);
    string(node.id, `node ${i}.id`);
    if (ids.has(node.id)) fail(`duplicate node id ${node.id}`);
    ids.add(node.id);
    if (node.kind === "path") {
      if (
        !Array.isArray(node.commands) ||
        !Array.isArray(node.commands[0]) ||
        node.commands[0][0] !== "M"
      )
        fail(`${node.id}: path must start with M`);
      const lengths = { M: 3, L: 3, C: 7, Q: 5, Z: 1 };
      for (const command of node.commands) {
        if (!Array.isArray(command) || lengths[command[0]] !== command.length)
          fail(`${node.id}: invalid path command`);
        command
          .slice(1)
          .forEach((value) => number(value, `${node.id} path coordinate`));
      }
      if (node.fill !== null) paint(node.fill, `${node.id}.fill`);
      if (node.stroke !== null) {
        paint(node.stroke, `${node.id}.stroke`);
        number(node.stroke.width, `${node.id}.stroke.width`, { min: 0 });
        number(node.stroke.miterlimit, `${node.id}.stroke.miterlimit`, {
          min: 1,
        });
        if (!["butt", "round", "square"].includes(node.stroke.linecap))
          fail(`${node.id}: invalid linecap`);
        if (!["miter", "round", "bevel"].includes(node.stroke.linejoin))
          fail(`${node.id}: invalid linejoin`);
        if (node.stroke.dash !== undefined) {
          if (!Array.isArray(node.stroke.dash) || !node.stroke.dash.length)
            fail(`${node.id}: dash must be a nonempty array`);
          node.stroke.dash.forEach((value) =>
            number(value, `${node.id}.stroke.dash`, { min: 0 }),
          );
          if (!node.stroke.dash.some((value) => value > 0))
            fail(`${node.id}: dash cannot be all zeros`);
        }
      }
    } else if (node.kind === "text") {
      string(node.text, `${node.id}.text`, { empty: true });
      if (/[\r\n\t]/.test(node.text))
        fail(
          `${node.id}: text must be a single line with normalized whitespace`,
        );
      ["x", "y"].forEach((key) => number(node[key], `${node.id}.${key}`));
      if (node.baselineShift !== undefined)
        number(node.baselineShift, `${node.id}.baselineShift`);
      if (node.baselineShiftPt !== undefined) {
        number(node.baselineShiftPt, `${node.id}.baselineShiftPt`);
        if (Math.abs(node.baselineShiftPt) > 100)
          fail(`${node.id}: baselineShiftPt must be between -100 and 100`);
      }
      if (node.characterSpacing !== undefined) {
        number(node.characterSpacing, `${node.id}.characterSpacing`);
        if (
          Math.abs(((node.characterSpacing * width) / scene.width) * 7200) >
          400000
        )
          fail(
            `${node.id}: resulting character spacing exceeds the DrawingML range`,
          );
      }
      if (node.advanceCalibration !== undefined) {
        const calibration = node.advanceCalibration;
        if (
          !calibration ||
          typeof calibration !== "object" ||
          Array.isArray(calibration)
        )
          fail(`${node.id}: invalid advance calibration`);
        if (node.characterSpacing)
          fail(`${node.id}: choose one character spacing calibration model`);
        number(
          calibration.quantumPt,
          `${node.id}.advanceCalibration.quantumPt`,
          { positive: true },
        );
        if (calibration.quantumPt > 1)
          fail(`${node.id}: advance quantum must not exceed one point`);
        if (
          calibration.mode !== undefined &&
          !["signed", "expand-only"].includes(calibration.mode)
        )
          fail(`${node.id}: invalid advance calibration mode`);
        if (
          !Array.isArray(calibration.glyphAdvances) ||
          !calibration.glyphAdvances.length
        )
          fail(`${node.id}: calibration requires glyph advances`);
        for (const advance of calibration.glyphAdvances)
          number(advance, `${node.id} glyph advance`);
      }
      ["width", "ascent", "descent"].forEach((key) =>
        number(node[key], `${node.id}.${key}`, { min: 0 }),
      );
      number(node.fontSize, `${node.id}.fontSize`, { positive: true });
      string(node.fontFamily, `${node.id}.fontFamily`);
      string(node.fontId, `${node.id}.fontId`);
      if (!(
        node.fontWeight === "normal" ||
        node.fontWeight === "bold" ||
        /^[1-9]00$/.test(String(node.fontWeight))
      ))
        fail(`${node.id}: invalid fontWeight`);
      if (!["normal", "italic", "oblique"].includes(node.fontStyle))
        fail(`${node.id}: invalid fontStyle`);
      if (!["start", "middle", "end"].includes(node.anchor))
        fail(`${node.id}: invalid text anchor`);
      paint(node.fill, `${node.id}.fill`);
      const fontPoints = ((node.fontSize * width) / scene.width) * 72;
      if (fontPoints < 1 || fontPoints > 4000)
        fail(
          `${node.id}: resulting font size must be between 1 and 4000 points`,
        );
    } else fail(`${node.id}: unknown node kind ${node.kind}`);
  });
  return { width, height, title, scale: (width * EMU_PER_INCH) / scene.width };
}

// Geometry bounds include curve extrema, not just endpoints or control points.
function pathBounds(commands) {
  let x = 0,
    y = 0,
    sx = 0,
    sy = 0;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  function include(px, py) {
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }
  function roots(p0, p1, p2, p3) {
    const a = -p0 + 3 * p1 - 3 * p2 + p3;
    const b = 2 * (p0 - 2 * p1 + p2);
    const c = p1 - p0;
    if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
    const d = b * b - 4 * a * c;
    return d < 0
      ? []
      : [(-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a)];
  }
  for (const c of commands) {
    if (c[0] === "M") {
      [x, y] = c.slice(1);
      sx = x;
      sy = y;
      include(x, y);
    } else if (c[0] === "L") {
      [x, y] = c.slice(1);
      include(x, y);
    } else if (c[0] === "Z") {
      x = sx;
      y = sy;
      include(x, y);
    } else if (c[0] === "Q") {
      const [, cx, cy, ex, ey] = c;
      const candidates = [
        (x - cx) / (x - 2 * cx + ex),
        (y - cy) / (y - 2 * cy + ey),
      ];
      for (const t of candidates)
        if (t > 0 && t < 1)
          include(
            (1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t * t * ex,
            (1 - t) ** 2 * y + 2 * (1 - t) * t * cy + t * t * ey,
          );
      x = ex;
      y = ey;
      include(x, y);
    } else if (c[0] === "C") {
      const [, x1, y1, x2, y2, ex, ey] = c;
      const candidates = [...roots(x, x1, x2, ex), ...roots(y, y1, y2, ey)];
      for (const t of candidates)
        if (t > 0 && t < 1)
          include(
            (1 - t) ** 3 * x +
              3 * (1 - t) ** 2 * t * x1 +
              3 * (1 - t) * t * t * x2 +
              t ** 3 * ex,
            (1 - t) ** 3 * y +
              3 * (1 - t) ** 2 * t * y1 +
              3 * (1 - t) * t * t * y2 +
              t ** 3 * ey,
          );
      x = ex;
      y = ey;
      include(x, y);
    }
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
function rounded(value) {
  if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE)
    fail("coordinate exceeds the DrawingML range");
  return Math.round(value);
}
function solid(p) {
  if (!p) return "<a:noFill/>";
  return `<a:solidFill><a:srgbClr val="${p.color.toUpperCase()}"><a:alpha val="${Math.round(p.opacity * 100000)}"/></a:srgbClr></a:solidFill>`;
}
function line(stroke, scale) {
  if (!stroke || stroke.width === 0) return "<a:ln><a:noFill/></a:ln>";
  const width = rounded(stroke.width * scale);
  if (width > 20116800) fail("stroke width exceeds the DrawingML range");
  let dash = '<a:prstDash val="solid"/>';
  if (stroke.dash) {
    const values =
      stroke.dash.length % 2 ? [...stroke.dash, ...stroke.dash] : stroke.dash;
    const parts = [];
    for (let i = 0; i < values.length; i += 2) {
      const d = rounded((values[i] / stroke.width) * 100000);
      const sp = rounded((values[i + 1] / stroke.width) * 100000);
      if (d > 2147483647 || sp > 2147483647)
        fail("dash length exceeds the DrawingML range");
      parts.push(`<a:ds d="${d}" sp="${sp}"/>`);
    }
    dash = `<a:custDash>${parts.join("")}</a:custDash>`;
  }
  const cap = { butt: "flat", round: "rnd", square: "sq" }[stroke.linecap];
  const miter = Math.round(stroke.miterlimit * 100000);
  if (miter > 2147483647) fail("miter limit exceeds the DrawingML range");
  const join =
    stroke.linejoin === "miter"
      ? `<a:miter lim="${miter}"/>`
      : `<a:${stroke.linejoin}/>`;
  return `<a:ln w="${width}" cap="${cap}" cmpd="sng" algn="ctr">${solid(stroke)}${dash}${join}<a:headEnd type="none"/><a:tailEnd type="none"/></a:ln>`;
}
function transform(bounds, scale) {
  const x = rounded(bounds.x * scale),
    y = rounded(bounds.y * scale);
  const width = Math.max(1, rounded(bounds.width * scale)),
    height = Math.max(1, rounded(bounds.height * scale));
  return {
    width,
    height,
    xml: `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${width}" cy="${height}"/></a:xfrm>`,
  };
}
function nonvisual(node, id, text = false) {
  return `<p:nvSpPr><p:cNvPr id="${id}" name="${escape(node.id)}"/><p:cNvSpPr${text ? ' txBox="1"' : ""}/><p:nvPr/></p:nvSpPr>`;
}

function shadowEffect(shadow, scale) {
  if (!shadow) return "";
  const blurRad = rounded(shadow.blur * scale);
  const dist = rounded(shadow.distance * scale);
  // DrawingML の角度は 1度 = 60,000 単位（右が 0°、下が 90°）
  const dir = Math.round(((shadow.angle ?? 45) % 360) * 60000);
  const alphaVal = Math.round(shadow.opacity * 100000);
  return `<a:effectLst><a:outerShdw blurRad="${blurRad}" dist="${dist}" dir="${dir}" algn="tl" rotWithShape="0"><a:srgbClr val="${shadow.color.toUpperCase()}"><a:alpha val="${alphaVal}"/></a:srgbClr></a:outerShdw></a:effectLst>`;
}

function pathShape(node, id, scale) {
  const bounds = pathBounds(node.commands),
    box = transform(bounds, scale);
  const pt = (x, y) =>
    `<a:pt x="${rounded((x - bounds.x) * scale)}" y="${rounded((y - bounds.y) * scale)}"/>`;
  const commands = node.commands
    .map((c) => {
      if (c[0] === "Z") return "<a:close/>";
      const tag = { M: "moveTo", L: "lnTo", Q: "quadBezTo", C: "cubicBezTo" }[
        c[0]
      ];
      let points = "";
      for (let i = 1; i < c.length; i += 2) points += pt(c[i], c[i + 1]);
      return `<a:${tag}>${points}</a:${tag}>`;
    })
    .join("");
  //return `<p:sp>${nonvisual(node, id)}<p:spPr>${box.xml}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${box.width}" h="${box.height}" fill="${node.fill ? "norm" : "none"}" stroke="${node.stroke && node.stroke.width > 0 ? "1" : "0"}" extrusionOk="0">${commands}</a:path></a:pathLst></a:custGeom>${solid(node.fill)}${line(node.stroke, scale)}</p:spPr></p:sp>`;

  return `<p:sp>${nonvisual(node, id)}<p:spPr>${box.xml}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${box.width}" h="${box.height}" fill="${node.fill ? "norm" : "none"}" stroke="${node.stroke && node.stroke.width > 0 ? "1" : "0"}" extrusionOk="0">${commands}</a:path></a:pathLst></a:custGeom>${solid(node.fill)}${line(node.stroke, scale)}${shadowEffect(node.shadow, scale)}</p:spPr></p:sp>`;

}
function textShape(node, id, scale, physicalScale = scale) {
  const shift =
    node.anchor === "middle"
      ? node.width / 2
      : node.anchor === "end"
        ? node.width
        : 0;
  const fixedShift = ((node.baselineShiftPt ?? 0) * EMU_PER_INCH) / 72 / scale;
  const box = transform(
    {
      x: node.x - shift,
      y: node.y - node.ascent + (node.baselineShift ?? 0) + fixedShift,
      width: node.width,
      height: node.ascent + node.descent,
    },
    scale,
  );
  const size = Math.round(((node.fontSize * scale) / EMU_PER_INCH) * 7200);
  // A target-renderer profile can compensate advance drift without outlining
  // text or changing source layout. DrawingML tracking is in 1/100 point units.
  let tracking = node.characterSpacing
    ? ` spc="${roundWithStableTies(((node.characterSpacing * physicalScale) / EMU_PER_INCH) * 7200)}"`
    : "";
  if (node.advanceCalibration) {
    const {
      quantumPt,
      glyphAdvances,
      mode = "signed",
    } = node.advanceCalibration;
    const intervals = glyphAdvances.slice(0, -1);
    const error = intervals.reduce((sum, advance) => {
      const sourcePoints = ((advance * physicalScale) / EMU_PER_INCH) * 72;
      // Predict the target using its serialized 0.01pt font size. Otherwise two
      // SVG sizes that become the same PPTX font can fall on opposite grid sides.
      const targetPoints = (advance / node.fontSize) * (size / 100);
      const target = roundWithStableTies(targetPoints / quantumPt) * quantumPt;
      return sum + sourcePoints - target;
    }, 0);
    const correction = intervals.length ? error / intervals.length : 0;
    // Empirical renderer profile, not a universal text-shaping algorithm. The
    // final glyph's advance does not affect the origin of any following glyph.
    const signed = roundWithStableTies(correction * 100);
    const hundredths = mode === "expand-only" ? Math.max(0, signed) : signed;
    if (!Number.isFinite(hundredths) || Math.abs(hundredths) > 400000)
      fail(`${node.id}: advance calibration exceeds the DrawingML range`);
    tracking = ` spc="${hundredths}"`;
  }
  const bold =
    node.fontWeight === "bold" || Number(node.fontWeight) >= 600 ? 1 : 0;
  const italic = node.fontStyle === "normal" ? 0 : 1;
  //const face = escape(node.fontFamily);
  const exportFamily =
    node.fontFamily === "Noto Sans JP" ? "Yu Gothic" : node.fontFamily;
  const face = escape(exportFamily);

  const runProperties = `<a:rPr lang="en-US" sz="${size}"${tracking} b="${bold}" i="${italic}" dirty="0">${solid(node.fill)}<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/></a:rPr>`;
  return `<p:sp>${nonvisual(node, id, true)}<p:spPr>${box.xml}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" anchorCtr="0" horzOverflow="overflow" vertOverflow="overflow" spcFirstLastPara="0"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="l" marL="0" marR="0" indent="0"><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/></a:pPr><a:r>${runProperties}<a:t xml:space="preserve">${escape(node.text)}</a:t></a:r><a:endParaRPr lang="en-US" sz="${size}"/></a:p></p:txBody></p:sp>`;
}
function groupTree(children = "") {
  return `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${children}</p:spTree>`;
}
function relationships(entries) {
  return `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith("http") ? type : `${R}/${type}`}" Target="${target}"/>`).join("")}</Relationships>`;
}
function theme() {
  const colors = [
    ["dk1", "000000"],
    ["lt1", "FFFFFF"],
    ["dk2", "1F2937"],
    ["lt2", "F3F4F6"],
    ["accent1", "2563EB"],
    ["accent2", "DC2626"],
    ["accent3", "16A34A"],
    ["accent4", "9333EA"],
    ["accent5", "EA580C"],
    ["accent6", "0891B2"],
    ["hlink", "0000FF"],
    ["folHlink", "800080"],
  ];
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const fonts =
    '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const lines = [6350, 12700, 19050]
    .map(
      (w) =>
        `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${fill}<a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>`,
    )
    .join("");
  return `${XML}<a:theme xmlns:a="${A}" name="SVG PPTX"><a:themeElements><a:clrScheme name="SVG PPTX">${colors.map(([name, color]) => `<a:${name}><a:srgbClr val="${color}"/></a:${name}>`).join("")}</a:clrScheme><a:fontScheme name="SVG PPTX"><a:majorFont>${fonts}</a:majorFont><a:minorFont>${fonts}</a:minorFont></a:fontScheme><a:fmtScheme name="SVG PPTX"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${lines}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
}

function prepareScene(scene, options) {
  const dimensions = validate(scene, options);
  const { scale } = dimensions;
  const physicalScale =
    Math.round(dimensions.width * EMU_PER_INCH) / scene.width;
  const shapes = scene.nodes
    .map((node, i) =>
      node.kind === "path"
        ? pathShape(node, i + 2, scale)
        : textShape(node, i + 2, scale, physicalScale),
    )
    .join("");
  return { ...dimensions, shapes };
}

/** Apply all encoder checks, including transformed coordinates, without making a ZIP. */
export function validatePptxScene(scene, options = {}) {
  prepareScene(scene, options);
}

/** Encode an explicitly supported scene as a deterministic, editable single-slide PPTX. */
export async function encodePptx(scene, options = {}) {
  const { width, height, title, shapes } = prepareScene(scene, options);
  const ns = `xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${P}"`;
  const parts = new Map();
  const overrides = [
    [
      "ppt/presentation.xml",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml",
    ],
    [
      "ppt/slides/slide1.xml",
      "application/vnd.openxmlformats-officedocument.presentationml.slide+xml",
    ],
    [
      "ppt/slideMasters/slideMaster1.xml",
      "application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml",
    ],
    [
      "ppt/slideLayouts/slideLayout1.xml",
      "application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml",
    ],
    [
      "ppt/theme/theme1.xml",
      "application/vnd.openxmlformats-officedocument.theme+xml",
    ],
    [
      "docProps/core.xml",
      "application/vnd.openxmlformats-package.core-properties+xml",
    ],
    [
      "docProps/app.xml",
      "application/vnd.openxmlformats-officedocument.extended-properties+xml",
    ],
  ];
  parts.set(
    "[Content_Types].xml",
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.map(([name, type]) => `<Override PartName="/${name}" ContentType="${type}"/>`).join("")}</Types>`,
  );
  parts.set(
    "_rels/.rels",
    relationships([
      ["rId1", "officeDocument", "ppt/presentation.xml"],
      [
        "rId2",
        "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
        "docProps/core.xml",
      ],
      ["rId3", "extended-properties", "docProps/app.xml"],
    ]),
  );
  parts.set(
    "docProps/core.xml",
    `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escape(title)}</dc:title><dc:creator>svg-pptx-kit</dc:creator><cp:lastModifiedBy>svg-pptx-kit</cp:lastModifiedBy><cp:revision>1</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">1980-01-01T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">1980-01-01T00:00:00Z</dcterms:modified></cp:coreProperties>`,
  );
  parts.set(
    "docProps/app.xml",
    `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>svg-pptx-kit</Application><PresentationFormat>Custom</PresentationFormat><Slides>1</Slides><Notes>0</Notes><HiddenSlides>0</HiddenSlides><Company/><AppVersion>1.0</AppVersion></Properties>`,
  );
  parts.set(
    "ppt/presentation.xml",
    `${XML}<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="${rounded(width * EMU_PER_INCH)}" cy="${rounded(height * EMU_PER_INCH)}" type="custom"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>`,
  );
  parts.set(
    "ppt/_rels/presentation.xml.rels",
    relationships([
      ["rId1", "slideMaster", "slideMasters/slideMaster1.xml"],
      ["rId2", "slide", "slides/slide1.xml"],
    ]),
  );
  parts.set(
    "ppt/slides/slide1.xml",
    `${XML}<p:sld ${ns}><p:cSld name="${escape(title)}">${groupTree(shapes)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`,
  );
  parts.set(
    "ppt/slides/_rels/slide1.xml.rels",
    relationships([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
    ]),
  );
  parts.set(
    "ppt/slideMasters/slideMaster1.xml",
    `${XML}<p:sldMaster ${ns}><p:cSld name="SVG PPTX master">${groupTree()}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  parts.set(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    relationships([
      ["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"],
      ["rId2", "theme", "../theme/theme1.xml"],
    ]),
  );
  parts.set(
    "ppt/slideLayouts/slideLayout1.xml",
    `${XML}<p:sldLayout ${ns} type="blank" preserve="1"><p:cSld name="Blank">${groupTree()}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  );
  parts.set(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    relationships([
      ["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"],
    ]),
  );
  parts.set("ppt/theme/theme1.xml", theme());
  const zip = new JSZip();
  for (const [name, content] of parts)
    zip.file(name, content, { date: FIXED_DATE, createFolders: false });
  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
    platform: "DOS",
  });
}
