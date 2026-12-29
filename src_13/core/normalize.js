import sax from "sax";
import svgpath from "svgpath";

const SVG_NS = "http://www.w3.org/2000/svg";
//const SVG_NS = 'http://w3.org/'
const IDENTITY = [1, 0, 0, 1, 0, 0];
const NUMBER = "[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?";
const NUMBER_RE = new RegExp(`^${NUMBER}$`);
const LENGTH_RE = new RegExp(`^(${NUMBER})(px|pt|pc|mm|cm|in)?$`);
const UNITS = {
  px: 1,
  pt: 96 / 72,
  pc: 16,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  in: 96,
};
const MAX_INPUT = 5_000_000;
const MAX_NODES = 20_000;
const MAX_PATH_COMMANDS = 200_000;
const MAX_PATH_COORDINATES = 1_000_000;
const MAX_DEPTH = 64;
const MAX_COORDINATE = 1e9;
const NONVISUAL = new Set(["defs", "title", "desc", "metadata"]);
const SHAPES = new Set([
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
]);
const STYLE_PROPERTIES = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-opacity",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "color",
  "opacity",
  "display",
  "visibility",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "vector-effect",
  "marker-start",
  "marker-mid",
  "marker-end",
  "overflow",
]);
const INHERITED = new Set(
  [...STYLE_PROPERTIES].filter(
    (x) =>
      ![
        "opacity",
        "display",
        "vector-effect",
        "alignment-baseline",
        "overflow",
      ].includes(x),
  ),
);
const DEFAULT_STYLE = {
  fill: "black",
  "fill-opacity": "1",
  "fill-rule": "nonzero",
  stroke: "none",
  "stroke-opacity": "1",
  "stroke-width": "1",
  "stroke-linecap": "butt",
  "stroke-linejoin": "miter",
  "stroke-miterlimit": "4",
  "stroke-dasharray": "none",
  "stroke-dashoffset": "0",
  color: "black",
  opacity: "1",
  display: "inline",
  visibility: "visible",
  "font-size": "16",
  "font-weight": "normal",
  "font-style": "normal",
  "text-anchor": "start",
  "dominant-baseline": "auto",
  "alignment-baseline": "baseline",
  "vector-effect": "none",
  "marker-start": "none",
  "marker-mid": "none",
  "marker-end": "none",
  overflow: "visible",
};
const GEOMETRY_ATTRS = {
  svg: new Set([
    "width",
    "height",
    "viewBox",
    "preserveAspectRatio",
    "version",
  ]),
  g: new Set(),
  defs: new Set(),
  marker: new Set([
    "markerWidth",
    "markerHeight",
    "markerUnits",
    "refX",
    "refY",
    "orient",
    "viewBox",
    "preserveAspectRatio",
  ]),
  path: new Set(["d"]),
  rect: new Set(["x", "y", "width", "height", "rx", "ry"]),
  circle: new Set(["cx", "cy", "r"]),
  ellipse: new Set(["cx", "cy", "rx", "ry"]),
  line: new Set(["x1", "y1", "x2", "y2"]),
  polyline: new Set(["points"]),
  polygon: new Set(["points"]),
  text: new Set(["x", "y"]),
};
// Deliberately bounded named-color vocabulary. Hex or rgb() avoids ambiguity.
const COLORS = {
  black: "000000",
  silver: "C0C0C0",
  gray: "808080",
  grey: "808080",
  white: "FFFFFF",
  maroon: "800000",
  red: "FF0000",
  purple: "800080",
  fuchsia: "FF00FF",
  green: "008000",
  lime: "00FF00",
  olive: "808000",
  yellow: "FFFF00",
  navy: "000080",
  blue: "0000FF",
  teal: "008080",
  aqua: "00FFFF",
  cyan: "00FFFF",
  orange: "FFA500",
  aliceblue: "F0F8FF",
  rebeccapurple: "663399",
  darkgray: "A9A9A9",
  darkgrey: "A9A9A9",
  lightgray: "D3D3D3",
  lightgrey: "D3D3D3",
};

class SvgError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function fail(code, message) {
  throw new SvgError(code, message);
}
function validateXmlCharacters(value) {
  for (const character of value) {
    const c = character.codePointAt(0);
    if (
      (c < 0x20 && c !== 9 && c !== 10 && c !== 13) ||
      (c >= 0xd800 && c <= 0xdfff) ||
      c === 0xfffe ||
      c === 0xffff
    ) {
      fail("INVALID_XML", "SVG contains an invalid XML character.");
    }
  }
}
function finite(value, context) {
  if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE) {
    fail(
      "INVALID_NUMBER",
      `${context} must be finite and within ±${MAX_COORDINATE}.`,
    );
  }
  return value;
}
function number(value, context) {
  const input = String(value).trim();
  if (!NUMBER_RE.test(input))
    fail("INVALID_NUMBER", `${context} must be a single number.`);
  return finite(Number(input), context);
}
function length(value, context, fallback = 0) {
  if (value === undefined) return fallback;
  const match = String(value).trim().match(LENGTH_RE);
  if (!match)
    fail(
      "UNSUPPORTED_LENGTH",
      `${context} needs an absolute length (px, pt, pc, mm, cm, in); percentages and relative units are unsupported.`,
    );
  return finite(Number(match[1]) * UNITS[match[2] || "px"], context);
}
function nonnegative(value, context) {
  if (value < 0) fail("INVALID_GEOMETRY", `${context} cannot be negative.`);
  return value;
}
function numberList(value, context) {
  const input = String(value).trim();
  if (!input) return [];
  // Commas or whitespace must separate values; no arbitrary skipped characters.
  const tokens = input.split(/[\s,]+/);
  if (/^,|,$|,\s*,/.test(input))
    fail("INVALID_NUMBER", `${context} has an empty numeric item.`);
  return tokens.map((v) => number(v, context));
}
function alpha(value, context) {
  const input = String(value).trim();
  const result = input.endsWith("%")
    ? number(input.slice(0, -1), context) / 100
    : number(input, context);
  if (result < 0 || result > 1)
    fail(
      "INVALID_OPACITY",
      `${context} must be between 0 and 1 (or 0% and 100%).`,
    );
  return result;
}
function multiply(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ].map((v) => finite(v, "Transform"));
}
function point(m, x, y) {
  return [
    finite(m[0] * x + m[2] * y + m[4], "Transformed x"),
    finite(m[1] * x + m[3] * y + m[5], "Transformed y"),
  ];
}
function transform(value) {
  if (value === undefined || value.trim() === "") return [...IDENTITY];
  const input = value.trim();
  const re = /([a-zA-Z]+)\s*\(([^()]*)\)/g;
  let result = [...IDENTITY],
    end = 0,
    match;
  while ((match = re.exec(input))) {
    if (
      !(end === 0 ? /^\s*$/ : /^\s*(?:,\s*)?$/).test(
        input.slice(end, match.index),
      )
    )
      fail("INVALID_TRANSFORM", "Malformed transform list.");
    const args = numberList(match[2], `${match[1]} transform`);
    let m;
    switch (match[1]) {
      case "matrix":
        if (args.length === 6) m = args;
        break;
      case "translate":
        if (args.length === 1 || args.length === 2)
          m = [1, 0, 0, 1, args[0], args[1] || 0];
        break;
      case "scale":
        if (args.length === 1 || args.length === 2)
          m = [args[0], 0, 0, args[1] ?? args[0], 0, 0];
        break;
      case "rotate": {
        if (args.length !== 1 && args.length !== 3) break;
        const angle = (args[0] * Math.PI) / 180,
          c = Math.cos(angle),
          s = Math.sin(angle);
        const [cx, cy] = args.length === 3 ? args.slice(1) : [0, 0];
        m = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
        break;
      }
      case "skewX":
        if (args.length === 1)
          m = [1, 0, Math.tan((args[0] * Math.PI) / 180), 1, 0, 0];
        break;
      case "skewY":
        if (args.length === 1)
          m = [1, Math.tan((args[0] * Math.PI) / 180), 0, 1, 0, 0];
        break;
      default:
        fail("UNSUPPORTED_TRANSFORM", `Unsupported transform: ${match[1]}.`);
    }
    if (!m)
      fail(
        "INVALID_TRANSFORM",
        `${match[1]} has the wrong number of arguments.`,
      );
    result = multiply(result, m);
    end = re.lastIndex;
  }
  if (!end || !/^\s*$/.test(input.slice(end)))
    fail("INVALID_TRANSFORM", "Malformed transform list.");
  return result;
}
function uniformScale(m) {
  const x = Math.hypot(m[0], m[1]),
    y = Math.hypot(m[2], m[3]);
  const tolerance = 1e-10 * Math.max(1, x, y);
  if (
    Math.abs(x - y) > tolerance ||
    Math.abs(m[0] * m[2] + m[1] * m[3]) > tolerance * Math.max(1, x, y)
  )
    return null;
  return x;
}

function parseXml(source, report) {
  if (typeof source !== "string" || !source.trim())
    fail("INVALID_XML", "SVG input must be a nonempty string.");
  if (source.length > MAX_INPUT)
    fail("INPUT_LIMIT", `SVG input exceeds ${MAX_INPUT} characters.`);
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source))
    fail("UNSAFE_XML", "DTD and entity declarations are forbidden.");
  validateXmlCharacters(source);
  const parser = sax.parser(true, {
    trim: false,
    normalize: false,
    strictEntities: true,
    xmlns: true,
  });
  const stack = [],
    roots = [],
    ids = new Set();
  let count = 0,
    attributeNames;
  parser.onerror = (error) => {
    throw new SvgError("INVALID_XML", error.message.split("\n")[0]);
  };
  parser.onprocessinginstruction = (instruction) => {
    if (instruction.name.toLowerCase() !== "xml")
      fail("UNSUPPORTED_XML", "XML processing instructions are unsupported.");
  };
  parser.onopentagstart = () => {
    attributeNames = new Set();
  };
  parser.onattribute = (attribute) => {
    // sax's strict mode does not reject duplicate attributes by itself.
    const key = `${attribute.uri}|${attribute.local}`;
    if (attributeNames.has(key))
      fail("INVALID_XML", `Duplicate XML attribute: ${attribute.name}.`);
    attributeNames.add(key);
    validateXmlCharacters(attribute.value);
  };
  parser.onopentag = (tag) => {
    if (++count > MAX_NODES || stack.length >= MAX_DEPTH)
      fail("INPUT_LIMIT", "SVG exceeds the node or nesting limit.");
    const local = tag.name.split(":").at(-1).toLowerCase();
    if (["script", "foreignobject"].includes(local))
      fail("UNSAFE_SVG", `${tag.name} is forbidden.`);
    // Stylesheets in <defs> also affect elements outside that nonvisual subtree.
    if (["style", "link"].includes(local))
      fail(
        "UNSUPPORTED_ELEMENT",
        "Stylesheet elements are unsupported, including inside defs/metadata.",
      );
    for (const name of Object.keys(tag.attributes)) {
      if (/^on/i.test(name) || name === "href" || name.endsWith(":href"))
        fail(
          "UNSAFE_SVG",
          `${name} references or event handlers are forbidden.`,
        );
    }
    const node = {
      name: tag.name,
      attrs: Object.fromEntries(
        Object.entries(tag.attributes).map(([key, a]) => [key, a.value]),
      ),
      children: [],
      content: "",
      order: count,
    };
    if (node.attrs.id !== undefined) {
      if (!node.attrs.id) fail("INVALID_ID", "SVG IDs cannot be empty.");
      if (ids.has(node.attrs.id))
        report(
          "error",
          "DUPLICATE_ID",
          `Duplicate SVG ID: ${node.attrs.id}.`,
          node,
        );
      ids.add(node.attrs.id);
    }
    if (stack.length) stack.at(-1).children.push(node);
    else roots.push(node);
    stack.push(node);
  };
  parser.onclosetag = () => {
    stack.pop();
  };
  const append = (text) => {
    validateXmlCharacters(text);
    if (stack.length) stack.at(-1).content += text;
    else if (text.trim())
      fail("INVALID_XML", "Text outside the SVG root is unsupported.");
  };
  parser.ontext = append;
  parser.oncdata = append;
  parser.write(source).close();
  if (roots.length !== 1 || roots[0].name !== "svg")
    fail(
      "INVALID_ROOT",
      "The document must contain exactly one unprefixed <svg> root.",
    );
  return { root: roots[0], ids };
}

function validateAttributes(node) {
  const allowed = GEOMETRY_ATTRS[node.name];
  for (const [key, value] of Object.entries(node.attrs)) {
    if (key === "xmlns") {
      if (value !== SVG_NS)
        fail(
          "UNSUPPORTED_NAMESPACE",
          "SVG elements must use the SVG namespace.",
        );
      continue;
    }
    if (
      key === "xmlns:xlink" ||
      key === "xmlns:xml" ||
      key.startsWith("aria-") ||
      key.startsWith("data-") ||
      ["id", "role", "focusable", "xml:lang", "lang"].includes(key)
    )
      continue;
    if (key === "xml:space") {
      if (value !== "default" && value !== "preserve")
        fail(
          "UNSUPPORTED_WHITESPACE",
          "xml:space must be default or preserve.",
        );
      continue;
    }
    if (key === "overflow" && node.name !== "marker")
      fail(
        "UNSUPPORTED_ATTRIBUTE",
        "overflow is supported only on marker definitions.",
      );
    if (key === "transform" && node.name === "marker")
      fail(
        "UNSUPPORTED_MARKER_TRANSFORM",
        "Apply marker content transforms to a child <g>; marker transform is unsupported.",
      );
    if (
      key === "transform" ||
      key === "style" ||
      STYLE_PROPERTIES.has(key) ||
      allowed?.has(key)
    )
      continue;
    fail(
      "UNSUPPORTED_ATTRIBUTE",
      `Attribute ${key} is unsupported on <${node.name}>.`,
    );
  }
}
function computeStyle(node, parent, { allowContextPaint = false } = {}) {
  const style = { ...DEFAULT_STYLE };
  if (node.name === "marker") style.overflow = "hidden";
  for (const key of INHERITED)
    if (parent?.[key] !== undefined) style[key] = parent[key];
  const supplied = {};
  for (const [key, value] of Object.entries(node.attrs))
    if (STYLE_PROPERTIES.has(key)) supplied[key] = value.trim();
  if (node.attrs.style !== undefined) {
    if (/\/\*|[{}@]|!important/i.test(node.attrs.style))
      fail(
        "UNSUPPORTED_STYLE",
        "CSS comments, rules, at-rules and !important are unsupported.",
      );
    for (const declaration of node.attrs.style.split(";")) {
      if (!declaration.trim()) continue;
      const colon = declaration.indexOf(":");
      if (colon < 1)
        fail(
          "INVALID_STYLE",
          "A style declaration needs a property and value.",
        );
      const key = declaration.slice(0, colon).trim().toLowerCase(),
        value = declaration.slice(colon + 1).trim();
      if (!STYLE_PROPERTIES.has(key))
        fail("UNSUPPORTED_STYLE", `CSS property ${key} is unsupported.`);
      if (key === "overflow" && node.name !== "marker")
        fail(
          "UNSUPPORTED_STYLE",
          "overflow is supported only on marker definitions.",
        );
      if (!value)
        fail("INVALID_STYLE", `CSS property ${key} has an empty value.`);
      supplied[key] = value;
    }
  }
  for (const [key, value] of Object.entries(supplied)) {
    if (value === "inherit") {
      if (parent?.[key] !== undefined) style[key] = parent[key];
      else if (DEFAULT_STYLE[key] !== undefined)
        style[key] = DEFAULT_STYLE[key];
      else delete style[key];
    } else style[key] = value;
  }
  if (style.color.toLowerCase() === "currentcolor")
    style.color = parent?.color ?? "black";
  if (!["visible", "hidden"].includes(style.overflow))
    fail(
      "UNSUPPORTED_MARKER_OVERFLOW",
      "Marker overflow must be visible or hidden.",
    );
  markerReference(style["marker-start"]);
  markerReference(style["marker-end"]);
  if (markerReference(style["marker-mid"]) !== null)
    fail(
      "UNSUPPORTED_MARKER_MID",
      "marker-mid is unsupported; use explicit editable shapes for intermediate symbols.",
    );
  if (style["fill-rule"] !== "nonzero")
    fail("UNSUPPORTED_FILL_RULE", "Only nonzero fill-rule is supported.");
  if (style["vector-effect"] !== "none")
    fail("UNSUPPORTED_VECTOR_EFFECT", "vector-effect is unsupported.");
  if (!["inline", "none"].includes(style.display))
    fail(
      "UNSUPPORTED_DISPLAY",
      "Only display:inline and display:none are supported.",
    );
  if (!["visible", "hidden", "collapse"].includes(style.visibility))
    fail("UNSUPPORTED_VISIBILITY", "Unsupported visibility value.");
  if (!["butt", "round", "square"].includes(style["stroke-linecap"]))
    fail("UNSUPPORTED_LINECAP", "Unsupported stroke-linecap.");
  if (!["miter", "round", "bevel"].includes(style["stroke-linejoin"]))
    fail("UNSUPPORTED_LINEJOIN", "Unsupported stroke-linejoin.");
  if (!["start", "middle", "end"].includes(style["text-anchor"]))
    fail("UNSUPPORTED_TEXT_ANCHOR", "Unsupported text-anchor.");
  if (!["auto", "alphabetic"].includes(style["dominant-baseline"]))
    fail(
      "UNSUPPORTED_BASELINE",
      "Only the alphabetic text baseline is supported.",
    );
  if (!["baseline", "alphabetic"].includes(style["alignment-baseline"]))
    fail(
      "UNSUPPORTED_BASELINE",
      "Only the alphabetic text baseline is supported.",
    );
  if (!["normal", "italic"].includes(style["font-style"]))
    fail(
      "UNSUPPORTED_FONT_STYLE",
      "Only normal and italic font styles are supported.",
    );
  if (!["normal", "bold", "400", "700"].includes(style["font-weight"]))
    fail(
      "UNSUPPORTED_FONT_WEIGHT",
      "Only normal/400 and bold/700 font weights are supported.",
    );
  alpha(style.opacity, "opacity");
  alpha(style["fill-opacity"], "fill-opacity");
  alpha(style["stroke-opacity"], "stroke-opacity");
  nonnegative(length(style["stroke-width"], "stroke-width"), "stroke-width");
  if (number(style["stroke-miterlimit"], "stroke-miterlimit") < 1)
    fail("INVALID_STROKE", "stroke-miterlimit must be at least 1.");
  if (length(style["stroke-dashoffset"], "stroke-dashoffset") !== 0)
    fail(
      "UNSUPPORTED_DASH_OFFSET",
      "Nonzero stroke-dashoffset is unsupported.",
    );
  if (length(style["font-size"], "font-size") <= 0)
    fail("INVALID_FONT_SIZE", "font-size must be positive.");
  if (style.color.trim().toLowerCase() === "none")
    fail(
      "UNSUPPORTED_COLOR",
      "color:none is not a CSS color. Use a concrete color for currentColor.",
    );
  color(style.color, "black");
  for (const value of [style.fill, style.stroke]) {
    if (!(
      allowContextPaint &&
      ["context-fill", "context-stroke"].includes(value.toLowerCase())
    ))
      color(value, style.color);
  }
  dashArray(style["stroke-dasharray"]);
  return style;
}
function color(value, currentColor, contextPaint) {
  const input = String(value).trim().toLowerCase();
  if (input === "none") return null;
  if (input === "context-fill" || input === "context-stroke") {
    if (!contextPaint)
      fail(
        "UNSUPPORTED_CONTEXT_PAINT",
        "context-fill/context-stroke are supported only inside a referenced marker.",
      );
    const paint = contextPaint[input === "context-fill" ? "fill" : "stroke"];
    return paint ? { ...paint } : null;
  }
  if (input === "currentcolor") {
    if (String(currentColor).trim().toLowerCase() === "currentcolor")
      fail("UNSUPPORTED_COLOR", "Circular currentColor is unsupported.");
    return color(currentColor, "black");
  }
  if (input === "transparent") return { color: "000000", opacity: 0 };
  if (COLORS[input]) return { color: COLORS[input], opacity: 1 };
  const hex = input.match(
    /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i,
  );
  if (hex) {
    const value =
      hex[1].length <= 4 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return {
      color: value.slice(0, 6).toUpperCase(),
      opacity: value.length === 8 ? parseInt(value.slice(6), 16) / 255 : 1,
    };
  }
  const rgb = input.match(/^(rgb|rgba)\(([^()]*)\)$/);
  if (rgb) {
    const parts = rgb[2].split(",").map((part) => part.trim());
    if (parts.length !== (rgb[1] === "rgb" ? 3 : 4))
      fail(
        "UNSUPPORTED_COLOR",
        "rgb()/rgba() must use comma-separated channels.",
      );
    const percentage = parts.slice(0, 3).map((p) => p.endsWith("%"));
    if (percentage.some(Boolean) && !percentage.every(Boolean))
      fail(
        "UNSUPPORTED_COLOR",
        "RGB channels must all be numbers or all percentages.",
      );
    const channels = parts.slice(0, 3).map((p) => {
      const n = p.endsWith("%")
        ? (number(p.slice(0, -1), "RGB channel") * 255) / 100
        : number(p, "RGB channel");
      if (n < 0 || n > 255)
        fail("INVALID_COLOR", "RGB channels are outside their valid range.");
      return Math.round(n).toString(16).padStart(2, "0");
    });
    return {
      color: channels.join("").toUpperCase(),
      opacity: parts.length === 4 ? alpha(parts[3], "Color alpha") : 1,
    };
  }
  fail(
    "UNSUPPORTED_COLOR",
    `Unsupported color or paint: ${value}. Use hex or comma-separated rgb()/rgba().`,
  );
}
function dashArray(value) {
  if (value === "none") return undefined;
  const input = String(value).trim();
  if (!input || /^,|,$|,\s*,/.test(input))
    fail("INVALID_DASH_ARRAY", "Invalid stroke-dasharray.");
  const values = input
    .split(/[\s,]+/)
    .map((item) =>
      nonnegative(length(item, "stroke-dasharray"), "stroke-dasharray"),
    );
  if (values.every((v) => v === 0)) return undefined;
  // Zero-length dashes have renderer-specific cap behavior; reject rather than guess.
  if (values.some((v) => v === 0))
    fail(
      "UNSUPPORTED_DASH_ARRAY",
      "Zero-length dash or gap components are unsupported.",
    );
  return values.length % 2 ? values.concat(values) : values;
}

function viewport(root, report) {
  const a = root.attrs;
  let vb;
  if (a.viewBox !== undefined) {
    vb = numberList(a.viewBox, "viewBox");
    if (vb.length !== 4 || vb[2] <= 0 || vb[3] <= 0)
      fail(
        "INVALID_VIEWBOX",
        "viewBox must have four numbers and positive width/height.",
      );
  }
  let width, height;
  if (a.width === undefined && a.height === undefined && vb) {
    [width, height] = vb.slice(2);
    report(
      "warning",
      "VIEWPORT_FROM_VIEWBOX",
      "No explicit viewport size: using viewBox width and height as CSS pixels.",
      root,
    );
  } else {
    if (a.width === undefined || a.height === undefined)
      fail(
        "MISSING_VIEWPORT",
        "Provide both SVG width and height, or omit both and provide viewBox.",
      );
    width = length(a.width, "SVG width");
    height = length(a.height, "SVG height");
  }
  if (width <= 0 || height <= 0)
    fail("INVALID_VIEWPORT", "SVG width and height must be positive.");
  const par = (a.preserveAspectRatio ?? "xMidYMid meet").trim().split(/\s+/);
  if (par[0] === "defer")
    fail(
      "UNSUPPORTED_ASPECT_RATIO",
      "preserveAspectRatio defer is unsupported.",
    );
  if (
    !/^(none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max))$/.test(par[0]) ||
    par.length > 2 ||
    (par[1] && !["meet", "slice"].includes(par[1]))
  ) {
    fail("INVALID_ASPECT_RATIO", "Invalid preserveAspectRatio.");
  }
  if (!vb) return { width, height, matrix: [...IDENTITY] };
  const [x, y, w, h] = vb;
  let sx = width / w,
    sy = height / h;
  let tx = -x * sx,
    ty = -y * sy;
  if (par[0] !== "none") {
    sx = sy = par[1] === "slice" ? Math.max(sx, sy) : Math.min(sx, sy);
    const ax = par[0].includes("xMid") ? 0.5 : par[0].includes("xMax") ? 1 : 0;
    const ay = par[0].includes("YMid") ? 0.5 : par[0].includes("YMax") ? 1 : 0;
    tx = -x * sx + (width - w * sx) * ax;
    ty = -y * sy + (height - h * sy) * ay;
  }
  return { width, height, matrix: [sx, 0, 0, sy, tx, ty] };
}

function geometry(node) {
  const a = node.attrs;
  const l = (key, fallback = 0) =>
    length(a[key], `${node.name}.${key}`, fallback);
  switch (node.name) {
    case "path":
      return a.d ?? "";
    case "rect": {
      const x = l("x"),
        y = l("y"),
        w = nonnegative(l("width"), "rect.width"),
        h = nonnegative(l("height"), "rect.height");
      let rx = nonnegative(
        l("rx", a.ry === undefined ? 0 : l("ry")),
        "rect.rx",
      );
      let ry = nonnegative(
        l("ry", a.rx === undefined ? 0 : l("rx")),
        "rect.ry",
      );
      rx = Math.min(rx, w / 2);
      ry = Math.min(ry, h / 2);
      if (w === 0 || h === 0) return "";
      if (rx === 0 || ry === 0) return `M${x} ${y}h${w}v${h}h${-w}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case "circle":
    case "ellipse": {
      if (
        node.name === "ellipse" &&
        (a.rx === undefined) !== (a.ry === undefined)
      )
        fail(
          "AMBIGUOUS_ELLIPSE_RADIUS",
          "Provide both rx and ry explicitly; omitted ellipse radii differ between SVG versions.",
        );
      const cx = l("cx"),
        cy = l("cy");
      const rx = nonnegative(
        l(node.name === "circle" ? "r" : "rx"),
        `${node.name}.rx`,
      );
      const ry =
        node.name === "circle" ? rx : nonnegative(l("ry"), "ellipse.ry");
      if (rx === 0 || ry === 0) return "";
      return `M${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}Z`;
    }
    case "line":
      return `M${l("x1")} ${l("y1")}L${l("x2")} ${l("y2")}`;
    case "polyline":
    case "polygon": {
      const p = numberList(a.points ?? "", `${node.name}.points`);
      if (p.length % 2)
        fail(
          "INVALID_GEOMETRY",
          `${node.name}.points must have complete x,y pairs.`,
        );
      if (p.length < 4) return "";
      return `M${p[0]} ${p[1]}${p
        .slice(2)
        .map((v, i) => (i % 2 === 0 ? `L${v}` : ` ${v}`))
        .join("")}${node.name === "polygon" ? "Z" : ""}`;
    }
    default:
      fail("UNSUPPORTED_ELEMENT", `Unsupported geometry: ${node.name}.`);
  }
}
function pathCommands(data, matrix) {
  const path = svgpath(data);
  if (path.err) fail("INVALID_PATH", path.err);
  if (path.segments.some((s) => !"MmLlHhVvCcSsQqTtAaZz".includes(s[0])))
    fail("UNSUPPORTED_PATH", "Only standard SVG path commands are supported.");
  const result = [];
  path
    .abs()
    .unshort()
    .unarc()
    .matrix(matrix)
    .iterate((segment, i, x, y) => {
      if (segment[0] === "H") result.push(["L", segment[1], y]);
      else if (segment[0] === "V") result.push(["L", x, segment[1]]);
      else result.push([...segment]);
    });
  for (const segment of result) {
    if (!["M", "L", "C", "Q", "Z"].includes(segment[0]))
      fail(
        "INVALID_PATH",
        `Path normalization left an unsupported ${segment[0]} command.`,
      );
    segment.slice(1).forEach((v) => finite(v, "Path coordinate"));
  }
  return result;
}
function paints(
  style,
  matrix,
  isLine = false,
  contextPaint,
  preserveInvisible = false,
) {
  const opacity = alpha(style.opacity, "opacity");
  let fill = isLine ? null : color(style.fill, style.color, contextPaint);
  let stroke = color(style.stroke, style.color, contextPaint);
  const width = length(style["stroke-width"], "stroke-width");
  if (width === 0 && !preserveInvisible) stroke = null;
  if (fill)
    fill = {
      ...fill,
      opacity: fill.opacity * alpha(style["fill-opacity"], "fill-opacity"),
    };
  if (stroke)
    stroke = {
      ...stroke,
      opacity:
        stroke.opacity * alpha(style["stroke-opacity"], "stroke-opacity"),
    };
  if (fill?.opacity === 0 && !preserveInvisible) fill = null;
  if (stroke?.opacity === 0 && !preserveInvisible) stroke = null;
  if (opacity < 1 && fill && stroke && !(preserveInvisible && opacity === 0))
    fail(
      "UNSUPPORTED_COMPOSITING",
      "Element opacity with both fill and stroke requires compositing; use explicit fill-opacity and stroke-opacity instead.",
    );
  if (fill) fill = { ...fill, opacity: fill.opacity * opacity };
  if (stroke) {
    const scale = uniformScale(matrix);
    if (scale === null)
      fail(
        "UNSUPPORTED_STROKE_TRANSFORM",
        "Nonuniform or skewed transforms of a visible stroke are unsupported.",
      );
    const dash = dashArray(style["stroke-dasharray"]);
    stroke = {
      ...stroke,
      opacity: stroke.opacity * opacity,
      width: finite(width * scale, "Transformed stroke width"),
      linecap: style["stroke-linecap"],
      linejoin: style["stroke-linejoin"],
      miterlimit: number(style["stroke-miterlimit"], "stroke-miterlimit"),
      ...(dash
        ? { dash: dash.map((d) => finite(d * scale, "Transformed dash")) }
        : {}),
    };
  }
  if (fill?.opacity === 0 && !preserveInvisible) fill = null;
  if ((stroke?.opacity === 0 || stroke?.width === 0) && !preserveInvisible)
    stroke = null;
  return { fill, stroke };
}

function markerReference(value) {
  const input = String(value).trim();
  if (input.toLowerCase() === "none") return null;
  const match = input.match(
    /^url\(\s*(?:"(#[^"\\\s()%]+)"|'(#[^'\\\s()%]+)'|(#[^"'\\\s()%]+))\s*\)$/i,
  );
  if (!match)
    fail(
      "UNSUPPORTED_MARKER_REFERENCE",
      "Markers require an unescaped local url(#id) reference; external URLs, fallbacks and escaped fragments are unsupported.",
    );
  return (match[1] ?? match[2] ?? match[3]).slice(1);
}

function pathSize(commands) {
  return {
    commands: commands.length,
    coordinates: commands.reduce(
      (total, command) => total + command.length - 1,
      0,
    ),
  };
}

function markerOrient(value = "0") {
  value = value.trim();
  if (value === "auto" || value === "auto-start-reverse") return value;
  const match = value
    .trim()
    .match(new RegExp(`^(${NUMBER})(deg|rad|grad|turn)?$`));
  if (!match)
    fail(
      "UNSUPPORTED_MARKER_ORIENT",
      "Marker orient must be auto, auto-start-reverse, or a numeric angle.",
    );
  const units = {
    deg: Math.PI / 180,
    rad: 1,
    grad: Math.PI / 200,
    turn: 2 * Math.PI,
  };
  return finite(
    Number(match[1]) * units[match[2] || "deg"],
    "Marker orientation",
  );
}

function hasMarkers(style) {
  return (
    markerReference(style["marker-start"]) !== null ||
    markerReference(style["marker-end"]) !== null
  );
}

function markerEndpoints(commands) {
  if (commands.some((c) => c[0] === "Z"))
    fail(
      "UNSUPPORTED_MARKER_HOST",
      "Markers currently require open paths/lines/polylines; closed-path tangent averaging is unsupported.",
    );
  const subpaths = [];
  let current, previous;
  const delta = (to, from) => [to[0] - from[0], to[1] - from[1]];
  const firstDirection = (vectors) =>
    vectors.find(([x, y]) => x !== 0 || y !== 0) ?? null;
  for (const command of commands) {
    if (command[0] === "M") {
      previous = command.slice(1);
      current = { start: previous, end: previous, segments: [] };
      subpaths.push(current);
      continue;
    }
    if (!current) fail("INVALID_PATH", "A marker path must begin with moveto.");
    const end = command.slice(-2);
    let startDirection, endDirection;
    if (command[0] === "L") {
      startDirection = endDirection = firstDirection([delta(end, previous)]);
    } else if (command[0] === "Q") {
      const control = command.slice(1, 3);
      startDirection = firstDirection([
        delta(control, previous),
        delta(end, previous),
      ]);
      endDirection = firstDirection([
        delta(end, control),
        delta(end, previous),
      ]);
    } else if (command[0] === "C") {
      const c1 = command.slice(1, 3),
        c2 = command.slice(3, 5);
      startDirection = firstDirection([
        delta(c1, previous),
        delta(c2, previous),
        delta(end, previous),
      ]);
      endDirection = firstDirection([
        delta(end, c2),
        delta(end, c1),
        delta(end, previous),
      ]);
    }
    current.segments.push({ startDirection, endDirection });
    current.end = end;
    previous = end;
  }
  if (!subpaths.length) return null;
  const startSubpath = subpaths[0],
    endSubpath = subpaths.at(-1);
  const nonzero = subpaths.some((p) =>
    p.segments.some((s) => s.startDirection),
  );
  const startDirection = startSubpath.segments.find(
    (s) => s.startDirection,
  )?.startDirection;
  const endDirection = [...endSubpath.segments]
    .reverse()
    .find((s) => s.endDirection)?.endDirection;
  if (nonzero && (!startDirection || !endDirection))
    fail(
      "UNSUPPORTED_MARKER_TANGENT",
      "A degenerate first/last subpath beside nonzero subpaths requires unsupported cross-subpath direction recovery; split it into separate paths.",
    );
  const angle = (direction) =>
    direction ? Math.atan2(direction[1], direction[0]) : 0;
  return {
    start: { point: startSubpath.start, angle: angle(startDirection) },
    end: { point: endSubpath.end, angle: angle(endDirection) },
  };
}

function compileMarker(node, ancestors, report) {
  try {
    let markerStyle;
    for (const ancestor of [...ancestors, node]) {
      if (
        !["svg", "g", "defs", "marker"].includes(ancestor.name) ||
        (ancestor !== node && ancestor.name === "marker")
      )
        fail(
          "UNSUPPORTED_MARKER_LOCATION",
          "A referenced marker must be declared under svg/g/defs, outside another marker.",
        );
      validateAttributes(ancestor);
      markerStyle = computeStyle(ancestor, markerStyle, {
        allowContextPaint: ancestor === node,
      });
    }
    if (hasMarkers(markerStyle))
      fail(
        "UNSUPPORTED_NESTED_MARKER",
        "Markers inside marker content are unsupported; remove inherited marker references from the definition.",
      );
    if (alpha(markerStyle.opacity, "marker opacity") !== 1)
      fail(
        "UNSUPPORTED_GROUP_OPACITY",
        "Marker container opacity requires compositing and is unsupported.",
      );
    const width = nonnegative(
      length(node.attrs.markerWidth, "markerWidth", 3),
      "markerWidth",
    );
    const height = nonnegative(
      length(node.attrs.markerHeight, "markerHeight", 3),
      "markerHeight",
    );
    const units = (node.attrs.markerUnits ?? "strokeWidth").trim();
    if (!["strokeWidth", "userSpaceOnUse"].includes(units))
      fail(
        "UNSUPPORTED_MARKER_UNITS",
        "markerUnits must be strokeWidth or userSpaceOnUse.",
      );
    const refX = number(node.attrs.refX ?? "0", "marker.refX"),
      refY = number(node.attrs.refY ?? "0", "marker.refY");
    const orient = markerOrient(node.attrs.orient);
    const markerViewport = viewport(
      {
        ...node,
        attrs: {
          width: String(width || 1),
          height: String(height || 1),
          ...(node.attrs.viewBox !== undefined
            ? { viewBox: node.attrs.viewBox }
            : {}),
          ...(node.attrs.preserveAspectRatio !== undefined
            ? { preserveAspectRatio: node.attrs.preserveAspectRatio }
            : {}),
        },
      },
      report,
    );
    const contents = [];
    function collect(child, parentStyle, parentMatrix, displayed) {
      if (["title", "desc", "metadata"].includes(child.name)) return;
      try {
        if (child.name !== "g" && !SHAPES.has(child.name))
          fail(
            "UNSUPPORTED_MARKER_CONTENT",
            "Referenced markers support basic shapes, paths and groups only.",
          );
        validateAttributes(child);
        const style = computeStyle(child, parentStyle, {
          allowContextPaint: true,
        });
        if (hasMarkers(style))
          fail(
            "UNSUPPORTED_NESTED_MARKER",
            "Nested/recursive marker references are unsupported.",
          );
        const matrix = multiply(parentMatrix, transform(child.attrs.transform));
        const visible = displayed && style.display !== "none";
        if (child.name === "g") {
          if (alpha(style.opacity, "marker group opacity") !== 1)
            fail(
              "UNSUPPORTED_GROUP_OPACITY",
              "Marker group opacity requires compositing and is unsupported.",
            );
          if (child.content.trim())
            fail(
              "UNSUPPORTED_MARKER_CONTENT",
              "Marker groups cannot contain text.",
            );
          for (const descendant of child.children)
            collect(descendant, style, matrix, visible);
          return;
        }
        if (
          child.children.some(
            (c) => !["title", "desc", "metadata"].includes(c.name),
          ) ||
          child.content.trim()
        )
          fail(
            "UNSUPPORTED_MARKER_CONTENT",
            "Marker shapes cannot contain visual children or text.",
          );
        const data = geometry(child);
        const commands = pathCommands(data, matrix); // Validate even currently hidden geometry.
        if (/[Aa]/.test(data))
          report(
            "warning",
            "ARC_APPROXIMATION",
            "Elliptical arcs in marker contents are approximated with cubic Bézier segments.",
            child,
          );
        if (visible && style.visibility === "visible" && data)
          contents.push({
            node: child,
            style,
            data,
            matrix,
            size: pathSize(commands),
          });
      } catch (error) {
        error.svgNode ??= child;
        throw error;
      }
    }
    if (node.content.trim())
      fail(
        "UNSUPPORTED_MARKER_CONTENT",
        "Marker definitions cannot contain raw text.",
      );
    // display on the definition/its ancestors does not disable a referenced marker.
    for (const child of node.children)
      collect(child, markerStyle, IDENTITY, true);
    return {
      node,
      units,
      orient,
      width,
      height,
      ref: point(markerViewport.matrix, refX, refY),
      viewport: markerViewport.matrix,
      overflow: markerStyle.overflow,
      contents,
    };
  } catch (error) {
    error.svgNode ??= node;
    throw error;
  }
}

function proveMarkerContained(marker, content, contextPaint) {
  if (marker.overflow === "visible") return;
  const matrix = multiply(marker.viewport, content.matrix);
  const commands = pathCommands(content.data, matrix);
  if (!commands.length) return;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  // Every Bézier lies within the convex hull of its control points. This bound
  // is conservative; inability to prove containment is an error, never clipping loss.
  for (const command of commands)
    for (let i = 1; i < command.length; i += 2) {
      minX = Math.min(minX, command[i]);
      maxX = Math.max(maxX, command[i]);
      minY = Math.min(minY, command[i + 1]);
      maxY = Math.max(maxY, command[i + 1]);
    }
  if (minX === Infinity) return;
  const style = content.style;
  const fill =
    content.node.name === "line"
      ? null
      : color(style.fill, style.color, contextPaint);
  const stroke = color(style.stroke, style.color, contextPaint);
  const hasFill =
    fill &&
    fill.opacity *
      alpha(style["fill-opacity"], "fill-opacity") *
      alpha(style.opacity, "opacity") >
      0;
  const hasStroke =
    stroke &&
    stroke.opacity *
      alpha(style["stroke-opacity"], "stroke-opacity") *
      alpha(style.opacity, "opacity") >
      0 &&
    length(style["stroke-width"], "stroke-width") > 0;
  if (!hasFill && !hasStroke) return;
  let padX = 0,
    padY = 0;
  if (hasStroke) {
    const join =
      style["stroke-linejoin"] === "miter"
        ? number(style["stroke-miterlimit"], "stroke-miterlimit")
        : 1;
    const cap = style["stroke-linecap"] === "square" ? Math.SQRT2 : 1;
    const radius =
      (length(style["stroke-width"], "stroke-width") / 2) * Math.max(join, cap);
    padX = radius * Math.hypot(matrix[0], matrix[2]);
    padY = radius * Math.hypot(matrix[1], matrix[3]);
  }
  const tolerance = 1e-9;
  if (
    minX - padX < -tolerance ||
    maxX + padX > marker.width + tolerance ||
    minY - padY < -tolerance ||
    maxY + padY > marker.height + tolerance
  ) {
    const error = new SvgError(
      "UNSUPPORTED_MARKER_CLIPPING",
      `Cannot prove all painted content of marker #${marker.node.attrs.id} stays inside its ${marker.width}×${marker.height} viewport. Enlarge its viewport or explicitly set overflow="visible"; marker clipping is not approximated.`,
    );
    error.svgNode = content.node;
    throw error;
  }
}

function textNode(
  node,
  style,
  matrix,
  space,
  resolveText,
  id,
  preserveInvisible = false,
) {
  if (node.children.some((child) => !NONVISUAL.has(child.name)))
    fail(
      "UNSUPPORTED_TEXT_CONTENT",
      "<text> must contain plain text only; tspan/textPath and nested elements are unsupported.",
    );
  if (/[\r\n\u2028\u2029]/u.test(node.content))
    fail(
      "UNSUPPORTED_MULTILINE_TEXT",
      "Use one source line per <text> element; newline handling differs across SVG text engines.",
    );
  let text = node.content.replace(/\t/g, " ");
  if (space !== "preserve") text = text.replace(/ +/g, " ").trim();
  if (!text) {
    if (preserveInvisible)
      fail(
        "UNSUPPORTED_EMPTY_TEXT",
        "Empty editable text has no stable font metrics; remove the element or provide a single line of text.",
      );
    return null;
  }
  const tolerance =
    1e-10 * Math.max(1, Math.abs(matrix[0]), Math.abs(matrix[3]));
  if (
    Math.abs(matrix[1]) > tolerance ||
    Math.abs(matrix[2]) > tolerance ||
    Math.abs(matrix[0] - matrix[3]) > tolerance ||
    matrix[0] <= 0
  ) {
    fail(
      "UNSUPPORTED_TEXT_TRANSFORM",
      "Editable text supports translation and positive uniform scale only.",
    );
  }
  if (!style["font-family"])
    fail(
      "MISSING_FONT_FAMILY",
      "Editable text requires an explicit font-family mapped to a pinned font file.",
    );
  let fontFamily = style["font-family"].trim();
  if (fontFamily.includes(","))
    fail(
      "UNSUPPORTED_FONT_FALLBACK",
      "Use one explicitly mapped font family; fallback lists are unsupported.",
    );
  if (/^["']/.test(fontFamily)) {
    if (fontFamily.at(-1) !== fontFamily[0])
      fail("INVALID_FONT_FAMILY", "Unmatched font-family quote.");
    fontFamily = fontFamily.slice(1, -1);
  }
  if (!fontFamily || /["'\\]/.test(fontFamily))
    fail("INVALID_FONT_FAMILY", "Invalid font-family name.");
  if (
    color(style.stroke, style.color) &&
    length(style["stroke-width"], "stroke-width") > 0
  )
    fail(
      "UNSUPPORTED_TEXT_STROKE",
      "Stroked text is unsupported while retaining editable text.",
    );
  let { fill } = paints(style, matrix, false, undefined, preserveInvisible);
  if (!fill && preserveInvisible) fill = { color: "000000", opacity: 0 };
  if (!fill) return null;
  const fontSize = length(style["font-size"], "font-size") * matrix[0];
  const fontWeight = ["bold", "700"].includes(style["font-weight"]) ? 700 : 400;
  const fontStyle = style["font-style"];
  if (typeof resolveText !== "function")
    fail(
      "FONT_RESOLVER_REQUIRED",
      "Text requires a synchronous resolveText callback.",
    );
  let metrics;
  try {
    metrics = resolveText({
      text,
      fontFamily,
      fontSize,
      fontWeight,
      fontStyle,
    });
  } catch (error) {
    fail(
      error?.code || "FONT_RESOLUTION_FAILED",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (
    !metrics ||
    typeof metrics.then === "function" ||
    ![metrics.width, metrics.ascent, metrics.descent].every(
      (v) => Number.isFinite(v) && v >= 0,
    ) ||
    metrics.ascent + metrics.descent <= 0 ||
    typeof metrics.fontId !== "string" ||
    !metrics.fontId
  ) {
    fail(
      "INVALID_FONT_METRICS",
      "resolveText must synchronously return nonnegative width/ascent/descent, positive total height, and a nonempty fontId.",
    );
  }
  [metrics.width, metrics.ascent, metrics.descent].forEach((v) =>
    finite(v, "Text metric"),
  );
  if (metrics.baselineShift !== undefined)
    finite(metrics.baselineShift, "Text baseline calibration");
  if (
    metrics.baselineShiftPt !== undefined &&
    (!Number.isFinite(metrics.baselineShiftPt) ||
      Math.abs(metrics.baselineShiftPt) > 100)
  ) {
    fail(
      "INVALID_FONT_METRICS",
      "baselineShiftPt must be a finite number between -100 and 100 absolute points.",
    );
  }
  if (metrics.characterSpacing !== undefined)
    finite(metrics.characterSpacing, "Text character spacing calibration");
  let advanceCalibration;
  if (metrics.advanceCalibration !== undefined) {
    const calibration = metrics.advanceCalibration;
    const glyphAdvances = Array.isArray(calibration?.glyphAdvances)
      ? [...calibration.glyphAdvances]
      : null;
    if (
      !calibration ||
      typeof calibration !== "object" ||
      Array.isArray(calibration) ||
      !Number.isFinite(calibration.quantumPt) ||
      calibration.quantumPt <= 0 ||
      calibration.quantumPt > 1 ||
      (calibration.mode !== undefined &&
        !["signed", "expand-only"].includes(calibration.mode)) ||
      !glyphAdvances ||
      glyphAdvances.length === 0 ||
      !glyphAdvances.every(
        (advance) =>
          Number.isFinite(advance) && Math.abs(advance) <= MAX_COORDINATE,
      )
    ) {
      fail(
        "INVALID_FONT_METRICS",
        "advanceCalibration requires 0 < quantumPt <= 1, a nonempty glyphAdvances array of finite scene-unit numbers within ±1e9, and optional mode signed or expand-only.",
      );
    }
    advanceCalibration = {
      quantumPt: calibration.quantumPt,
      glyphAdvances,
      ...(calibration.mode !== undefined ? { mode: calibration.mode } : {}),
    };
  }
  const [x, y] = point(
    matrix,
    length(node.attrs.x, "text.x"),
    length(node.attrs.y, "text.y"),
  );
  return {
    kind: "text",
    id,
    text,
    x,
    y,
    width: metrics.width,
    ascent: metrics.ascent,
    descent: metrics.descent,
    fontSize,
    fontFamily,
    fontWeight,
    fontStyle,
    fontId: metrics.fontId,
    anchor: style["text-anchor"],
    fill,
    ...(metrics.baselineShift ? { baselineShift: metrics.baselineShift } : {}),
    ...(metrics.baselineShiftPt
      ? { baselineShiftPt: metrics.baselineShiftPt }
      : {}),
    ...(metrics.characterSpacing
      ? { characterSpacing: metrics.characterSpacing }
      : {}),
    ...(advanceCalibration ? { advanceCalibration } : {}),
  };
}

/** Normalize an explicitly supported, self-contained SVG into editable scene nodes. */
export function normalizeSvg(
  svg,
  { resolveText, preserveInvisible = false } = {},
) {
  const scene = { width: 0, height: 0, nodes: [] };
  const diagnostics = [];
  const report = (severity, code, message, node) =>
    diagnostics.push({
      severity,
      code,
      message,
      ...(node
        ? { element: `${node.name}${node.attrs.id ? `#${node.attrs.id}` : ""}` }
        : {}),
    });
  let root, ids;
  try {
    ({ root, ids } = parseXml(svg, report));
  } catch (error) {
    report("error", error.code || "INVALID_XML", error.message);
    return { scene, diagnostics };
  }
  let vp;
  try {
    validateAttributes(root);
    vp = viewport(root, report);
  } catch (error) {
    report("error", error.code || "INVALID_SVG", error.message, root);
    return { scene, diagnostics };
  }
  scene.width = vp.width;
  scene.height = vp.height;
  const markerDefinitions = new Map(),
    compiledMarkers = new Map();
  function indexDefinitions(node, ancestors) {
    if (node.name === "marker" && node.attrs.id)
      markerDefinitions.set(node.attrs.id, { node, ancestors });
    for (const child of node.children)
      indexDefinitions(child, [...ancestors, node]);
  }
  indexDefinitions(root, []);
  let generatedId = 0,
    usedPathCommands = 0,
    usedPathCoordinates = 0,
    budgetExhausted = false;
  const makeId = (node) => {
    if (node.attrs.id) return node.attrs.id;
    let id;
    do {
      id = `svg-pptx-${++generatedId}`;
    } while (ids.has(id));
    ids.add(id);
    return id;
  };
  const makeInstanceId = (preferred) => {
    let id = preferred,
      suffix = 0;
    while (ids.has(id)) id = `${preferred}-${++suffix}`;
    ids.add(id);
    return id;
  };
  function reservePathBudget(size) {
    if (
      usedPathCommands + size.commands > MAX_PATH_COMMANDS ||
      usedPathCoordinates + size.coordinates > MAX_PATH_COORDINATES
    ) {
      budgetExhausted = true;
      fail(
        "INPUT_LIMIT",
        `Expanded SVG exceeds the ${MAX_PATH_COMMANDS} path command or ${MAX_PATH_COORDINATES} numeric coordinate budget.`,
      );
    }
    usedPathCommands += size.commands;
    usedPathCoordinates += size.coordinates;
  }
  function appendNode(node, pathBudgetReserved = false) {
    if (scene.nodes.length >= MAX_NODES) {
      budgetExhausted = true;
      fail("INPUT_LIMIT", `Expanded SVG exceeds ${MAX_NODES} editable nodes.`);
    }
    if (node.kind === "path" && !pathBudgetReserved)
      reservePathBudget(pathSize(node.commands));
    scene.nodes.push(node);
  }
  function expandMarkers(host, style, matrix, data, hostId, hidden = false) {
    if (!["path", "line", "polyline"].includes(host.name))
      fail(
        "UNSUPPORTED_MARKER_HOST",
        "Markers are supported on open path, line and polyline elements only.",
      );
    const hostOpacity = alpha(style.opacity, "host opacity");
    if (hostOpacity !== 1 && !(preserveInvisible && hostOpacity === 0))
      fail(
        "UNSUPPORTED_MARKER_COMPOSITING",
        "Host opacity with markers requires compositing; use explicit stroke-opacity/fill-opacity and marker paints.",
      );
    const localCommands = pathCommands(data, IDENTITY);
    const moveOnly =
      localCommands.length > 0 && !/[LlHhVvCcSsQqTtAa]/.test(data);
    const endpoints = markerEndpoints(localCommands);
    const contextPaint = {
      fill: color(style.fill, style.color),
      stroke: color(style.stroke, style.color),
    };
    for (const position of ["start", "end"]) {
      const id = markerReference(style[`marker-${position}`]);
      if (id === null) continue;
      if (!compiledMarkers.has(id)) {
        const entry = markerDefinitions.get(id);
        if (!entry)
          fail(
            "INVALID_MARKER_REFERENCE",
            `Marker #${id} does not exist or does not refer to a <marker>.`,
          );
        compiledMarkers.set(
          id,
          compileMarker(entry.node, entry.ancestors, report),
        );
      }
      const marker = compiledMarkers.get(id);
      if (moveOnly && typeof marker.orient !== "number")
        fail(
          "UNSUPPORTED_MARKER_TANGENT",
          "Automatic marker orientation on moveto-only paths and one-point polylines differs across renderers. Use numeric orient or add an explicit drawing segment, including a zero-length line when a point marker is intended.",
        );
      const units =
        marker.units === "strokeWidth"
          ? length(style["stroke-width"], "stroke-width")
          : 1;
      if (
        !endpoints ||
        marker.width === 0 ||
        marker.height === 0 ||
        units === 0
      )
        continue;
      const endpoint = endpoints[position];
      let angle =
        typeof marker.orient === "number" ? marker.orient : endpoint.angle;
      if (marker.orient === "auto-start-reverse" && position === "start")
        angle += Math.PI;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const placed = multiply(matrix, [
        c * units,
        s * units,
        -s * units,
        c * units,
        endpoint.point[0],
        endpoint.point[1],
      ]);
      const anchored = multiply(placed, [
        1,
        0,
        0,
        1,
        -marker.ref[0],
        -marker.ref[1],
      ]);
      const contentRoot = multiply(anchored, marker.viewport);
      for (let i = 0; i < marker.contents.length; i++) {
        const content = marker.contents[i];
        const contentMatrix = multiply(contentRoot, content.matrix);
        const paint = paints(
          content.style,
          contentMatrix,
          content.node.name === "line",
          contextPaint,
          preserveInvisible,
        );
        if (!paint.fill && !paint.stroke && !preserveInvisible) continue;
        if (hidden || hostOpacity === 0) {
          if (paint.fill) paint.fill.opacity = 0;
          if (paint.stroke) paint.stroke.opacity = 0;
        }
        // Reserve before allocating a repeated marker's transformed paths.
        reservePathBudget(content.size);
        proveMarkerContained(marker, content, contextPaint);
        const commands = pathCommands(content.data, contentMatrix);
        if (!commands.length) continue;
        appendNode(
          {
            kind: "path",
            id: makeInstanceId(
              `${hostId}--marker-${position}--${id}--${content.node.attrs.id ?? i + 1}`,
            ),
            commands,
            ...paint,
          },
          true,
        );
      }
    }
  }
  function visit(
    node,
    parentStyle,
    parentMatrix,
    parentSpace = "default",
    displayed = true,
    isRoot = false,
  ) {
    if (budgetExhausted) return;
    if (NONVISUAL.has(node.name) || node.name === "marker") return;
    try {
      if (
        node.name !== "g" &&
        node.name !== "text" &&
        !SHAPES.has(node.name) &&
        !(isRoot && node.name === "svg")
      )
        fail("UNSUPPORTED_ELEMENT", `<${node.name}> is unsupported.`);
      validateAttributes(node);
      const style = computeStyle(node, parentStyle);
      const matrix = isRoot
        ? multiply(transform(node.attrs.transform), parentMatrix)
        : multiply(parentMatrix, transform(node.attrs.transform));
      const space = node.attrs["xml:space"] ?? parentSpace;
      const visible = displayed && style.display !== "none";
      if (node.name === "svg" || node.name === "g") {
        const groupOpacity = alpha(style.opacity, "opacity");
        if (groupOpacity !== 1 && !(preserveInvisible && groupOpacity === 0))
          fail(
            "UNSUPPORTED_GROUP_OPACITY",
            "Group/root opacity requires compositing and is unsupported.",
          );
        if (node.content.trim())
          fail(
            "UNSUPPORTED_TEXT_CONTENT",
            "Text must be inside a <text> element.",
          );
        for (const child of node.children)
          visit(child, style, matrix, space, visible && groupOpacity !== 0);
        return;
      }
      if (node.name === "text") {
        // Validate hidden text without demanding a font file for content never painted.
        if ((!visible || style.visibility !== "visible") && !preserveInvisible)
          return;
        const result = textNode(
          node,
          style,
          matrix,
          space,
          resolveText,
          makeId(node),
          preserveInvisible,
        );
        if (result && (!visible || style.visibility !== "visible"))
          result.fill.opacity = 0;
        if (result) appendNode(result);
        return;
      }
      if (
        node.children.some((child) => !NONVISUAL.has(child.name)) ||
        node.content.trim()
      )
        fail(
          "UNSUPPORTED_SHAPE_CONTENT",
          "Shape elements must not contain text or visual child elements.",
        );
      let data = geometry(node);
      const markers = hasMarkers(style);
      if (markers && !data && node.name === "polyline") {
        const points = numberList(node.attrs.points ?? "", "polyline.points");
        if (points.length === 2) data = `M${points[0]} ${points[1]}`;
      }
      const paint = paints(
        style,
        matrix,
        node.name === "line",
        undefined,
        preserveInvisible,
      );
      const commands = pathCommands(data, matrix);
      if (/[Aa]/.test(data))
        report(
          "warning",
          "ARC_APPROXIMATION",
          "Elliptical arcs are approximated with cubic Bézier segments.",
          node,
        );
      if (!visible || style.visibility !== "visible") {
        if (!preserveInvisible) return;
        if (paint.fill) paint.fill.opacity = 0;
        if (paint.stroke) paint.stroke.opacity = 0;
      }
      if (
        !markers &&
        (!commands.length ||
          (!preserveInvisible && !paint.fill && !paint.stroke))
      )
        return;
      const id = makeId(node);
      if (commands.length && (preserveInvisible || paint.fill || paint.stroke))
        appendNode({ kind: "path", id, commands, ...paint });
      if (markers)
        expandMarkers(
          node,
          style,
          matrix,
          data,
          id,
          !visible || style.visibility !== "visible",
        );
    } catch (error) {
      report(
        "error",
        error.code || "INVALID_SVG",
        error.message,
        error.svgNode ?? node,
      );
    }
  }
  visit(root, undefined, vp.matrix, "default", true, true);
  return { scene, diagnostics };
}
