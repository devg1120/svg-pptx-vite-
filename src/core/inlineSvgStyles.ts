const SVG_NS = "http://www.w3.org/2000/svg";

const PRESENTATION_PROPS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-opacity",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
];

// コアエンジンが各要素で許可する属性のホワイトリスト
const ALLOWED_ATTRS = new Set([
  "id",
  "xmlns",
  "viewBox",
  "width",
  "height",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "d",
  "points",
  "transform",
  "marker-start",
  "marker-end",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "orient",
  "markerUnits",
  "xml:space",
  ...PRESENTATION_PROPS,
]);

// 任意の CSS 色名（brown, teal, coral 等）を #RRGGBB に正規化
let colorCtx: CanvasRenderingContext2D | null = null;
function normalizeColorValue(val: string): string {
  const trimmed = val.trim();
  if (
    !trimmed ||
    trimmed === "none" ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("rgb") ||
    trimmed.startsWith("url(")
  ) {
    return trimmed;
  }
  if (trimmed.toLowerCase() === "transparent") {
    return "none";
  }
  if (
    !trimmed ||
    trimmed === "none" ||
    trimmed === "transparent" ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("rgb") ||
    trimmed.startsWith("url(")
  ) {
    return trimmed;
  }
  if (!colorCtx && typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    colorCtx = canvas.getContext("2d");
  }
  if (colorCtx) {
    colorCtx.fillStyle = "#000000";
    colorCtx.fillStyle = trimmed;
    const resolved = colorCtx.fillStyle;
    if (resolved.startsWith("#")) {
      return resolved.toUpperCase();
    }
  }
  return trimmed;
}

// url(#patternId) や url(#gradientId) から代表色を抽出して単色 HEX に変換
function resolvePaintUrl(
  root: Element,
  paintVal: string,
  fallback = "#F8FAFC",
): string {
  const match = paintVal.match(/^url\(\s*['"]?#([^'")]+)['"]?\s*\)$/i);
  if (!match) return paintVal;
  const targetId = match[1];
  const refEl = Array.from(root.querySelectorAll("[id]")).find(
    (el) => el.getAttribute("id") === targetId,
  );
  if (!refEl) return fallback;

  // グラデーションなら最初の stop-color を採用
  const stop = refEl.querySelector("stop[stop-color]");
  if (stop) {
    const sc = normalizeColorValue(stop.getAttribute("stop-color") ?? "");
    if (sc && sc !== "none" && !sc.startsWith("url(")) return sc;
  }

  // パターンなら最初の塗りつぶし図形（背景 rect など）の色を採用
  const filledChild = Array.from(refEl.querySelectorAll("[fill]")).find(
    (el) => {
      const f = (el.getAttribute("fill") ?? "").trim().toLowerCase();
      return f && f !== "none" && f !== "transparent" && !f.startsWith("url(");
    },
  );
  if (filledChild) {
    return normalizeColorValue(filledChild.getAttribute("fill") ?? fallback);
  }

  return fallback;
}

function applyCssDeclarations(
  el: Element,
  declarations: string,
  overwrite = false,
) {
  for (const decl of declarations.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const rawVal = decl
      .slice(colonIdx + 1)
      .replace(/!important/gi, "")
      .trim();
    if (PRESENTATION_PROPS.includes(prop) && rawVal) {
      const val =
        prop === "fill" || prop === "stroke"
          ? normalizeColorValue(rawVal)
          : rawVal;
      if (overwrite || !el.hasAttribute(prop)) {
        el.setAttribute(prop, val);
      }
    }
  }
}

/**
 * D2 や Figma/Draw.io 等の SVG を svg-pptx-kit が受け入れられる正規化形式へ前処理する
 */
export function inlineSvgStyles(
  rawSvg: string,
  resolveFontFamily: (
    text: string,
    currentFamily: string,
    weight: 400 | 700,
  ) => string = (_t, ff) => ff || "NanumGothic",
): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.localName !== "svg") return rawSvg;

  // 1. D2 の外側ラッパー <svg> と内側メイン <svg> の統合
  const directInnerSvg = Array.from(root.children).find(
    (el) => el.localName === "svg",
  );
  if (directInnerSvg) {
    const innerViewBox = directInnerSvg.getAttribute("viewBox");
    const innerWidth = directInnerSvg.getAttribute("width");
    const innerHeight = directInnerSvg.getAttribute("height");
    if (innerViewBox) root.setAttribute("viewBox", innerViewBox);
    if (innerWidth) root.setAttribute("width", innerWidth);
    if (innerHeight) root.setAttribute("height", innerHeight);

    const children = Array.from(directInnerSvg.childNodes);
    directInnerSvg.replaceWith(...children);
  }

  // 1.5. アイコン等でさらにネストされた内側 <svg> をすべて <g transform="..."> に変換して展開
  let nestedSvgs = Array.from(root.querySelectorAll("svg"));
  while (nestedSvgs.length > 0) {
    for (const inner of nestedSvgs) {
      const x = parseFloat(inner.getAttribute("x") ?? "0") || 0;
      const y = parseFloat(inner.getAttribute("y") ?? "0") || 0;
      const w = parseFloat(inner.getAttribute("width") ?? "0") || 0;
      const h = parseFloat(inner.getAttribute("height") ?? "0") || 0;
      const vbRaw = inner.getAttribute("viewBox");

      const transforms: string[] = [];
      if (x !== 0 || y !== 0) {
        transforms.push(`translate(${x} ${y})`);
      }

      if (vbRaw) {
        const parts = vbRaw
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        if (parts.length === 4 && parts.every(Number.isFinite)) {
          const [vbX, vbY, vbW, vbH] = parts;
          if (w > 0 && h > 0 && vbW > 0 && vbH > 0) {
            const scale = Math.min(w / vbW, h / vbH);
            const offsetX = (w - vbW * scale) / 2;
            const offsetY = (h - vbH * scale) / 2;
            if (offsetX !== 0 || offsetY !== 0) {
              transforms.push(`translate(${offsetX} ${offsetY})`);
            }
            if (scale !== 1) {
              transforms.push(`scale(${scale})`);
            }
          }
          if (vbX !== 0 || vbY !== 0) {
            transforms.push(`translate(${-vbX} ${-vbY})`);
          }
        }
      }

      const g = doc.createElementNS(SVG_NS, "g");
      if (transforms.length) {
        g.setAttribute("transform", transforms.join(" "));
      }
      for (const prop of PRESENTATION_PROPS) {
        if (inner.hasAttribute(prop)) {
          g.setAttribute(prop, inner.getAttribute(prop)!);
        }
      }
      if (inner.hasAttribute("style")) {
        g.setAttribute("style", inner.getAttribute("style")!);
      }

      g.append(...Array.from(inner.childNodes));
      inner.replaceWith(g);
    }
    nestedSvgs = Array.from(root.querySelectorAll("svg"));
  }

  // 1.8. D2 のパターン装飾専用オーバーレイ（.dots-overlay）は単色化すると背景を覆い隠すため除去
  for (const overlay of Array.from(root.querySelectorAll(".dots-overlay"))) {
    overlay.remove();
  }
  // 2. <style> ブロックのルールを各要素のプレゼンテーション属性へ展開
  const styleElements = Array.from(root.querySelectorAll("style"));
  if (styleElements.length) {
    const cssText = styleElements.map((el) => el.textContent ?? "").join("\n");
    const cleanedCss = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
    const ruleRegex = /([^{}]+)\{([^{}]+)\}/g;
    let match: RegExpExecArray | null;

    while ((match = ruleRegex.exec(cleanedCss)) !== null) {
      const selectorGroup = match[1].trim();
      const declarations = match[2].trim();
      if (!selectorGroup || !declarations || selectorGroup.startsWith("@"))
        continue;

      for (const rawSelector of selectorGroup.split(",")) {
        const selector = rawSelector.trim();
        if (!selector) continue;
        try {
          const targets = root.querySelectorAll(selector);
          for (const el of Array.from(targets)) {
            applyCssDeclarations(el, declarations, false);
          }
        } catch {
          // 非対応セレクタはスキップ
        }
      }
    }
    for (const el of styleElements) el.remove();
  }

  // 3. 各要素のインライン style="..." 属性をプレゼンテーション属性へ展開
  for (const el of Array.from(root.querySelectorAll("[style]"))) {
    const styleAttr = el.getAttribute("style") ?? "";
    applyCssDeclarations(el, styleAttr, true);
    el.removeAttribute("style");
  }

  // 3.5. fill / stroke のカラーネーム正規化 ＆ url(#pattern/gradient) の単色置換
  for (const el of Array.from(root.querySelectorAll("[fill], [stroke]"))) {
    if (el.hasAttribute("fill")) {
      let fillVal = normalizeColorValue(el.getAttribute("fill") ?? "");
      if (fillVal.startsWith("url(")) {
        fillVal = resolvePaintUrl(root, fillVal, "#F8FAFC");
      }
      el.setAttribute("fill", fillVal);
    }
    if (el.hasAttribute("stroke")) {
      let strokeVal = normalizeColorValue(el.getAttribute("stroke") ?? "");
      if (strokeVal.startsWith("url(")) {
        strokeVal = resolvePaintUrl(root, strokeVal, "#64748B");
      }
      el.setAttribute("stroke", strokeVal);
    }
  }

  // 3.6. <g> とルート <svg> のグループ opacity を配下のリーフ要素へ分配して除去
  const groupContainers = [root, ...Array.from(root.querySelectorAll("g"))];
  for (const container of groupContainers) {
    if (!container.hasAttribute("opacity")) continue;
    const rawOp = parseFloat(container.getAttribute("opacity") ?? "1");
    container.removeAttribute("opacity");
    if (!Number.isFinite(rawOp) || rawOp >= 1) continue;
    const clampedOp = Math.max(0, rawOp);

    for (const leaf of Array.from(
      container.querySelectorAll(
        "path, rect, circle, ellipse, line, polyline, polygon, text",
      ),
    )) {
      const curFillOp = parseFloat(leaf.getAttribute("fill-opacity") ?? "1");
      const curStrokeOp = parseFloat(
        leaf.getAttribute("stroke-opacity") ?? "1",
      );
      if (Number.isFinite(curFillOp)) {
        leaf.setAttribute(
          "fill-opacity",
          String(Number((curFillOp * clampedOp).toFixed(4))),
        );
      }
      if (Number.isFinite(curStrokeOp)) {
        leaf.setAttribute(
          "stroke-opacity",
          String(Number((curStrokeOp * clampedOp).toFixed(4))),
        );
      }
    }
  }

  // 3.7. キャンバス全体サイズの背景用 <rect> を自動除去（余白クリック時の誤選択防止）
  const vbParts = (root.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const canvasW =
    parseFloat(root.getAttribute("width") ?? "") || vbParts[2] || 0;
  const canvasH =
    parseFloat(root.getAttribute("height") ?? "") || vbParts[3] || 0;
  const canvasX = vbParts.length === 4 ? vbParts[0] : 0;
  const canvasY = vbParts.length === 4 ? vbParts[1] : 0;

  if (canvasW > 0 && canvasH > 0) {
    // 描画要素の先頭（最背面）にある <rect> をチェック
    const firstVisual = Array.from(
      root.querySelectorAll(
        "rect, path, circle, ellipse, line, polyline, polygon, text",
      ),
    ).find((el) => !el.closest("defs, marker"));

    if (firstVisual && firstVisual.localName === "rect") {
      const rx =
        parseFloat(firstVisual.getAttribute("x") ?? String(canvasX)) || 0;
      const ry =
        parseFloat(firstVisual.getAttribute("y") ?? String(canvasY)) || 0;
      const rwRaw = (firstVisual.getAttribute("width") ?? "").trim();
      const rhRaw = (firstVisual.getAttribute("height") ?? "").trim();
      const rw = rwRaw === "100%" ? canvasW : parseFloat(rwRaw) || 0;
      const rh = rhRaw === "100%" ? canvasH : parseFloat(rhRaw) || 0;
      const stroke = (firstVisual.getAttribute("stroke") ?? "none")
        .trim()
        .toLowerCase();
      const strokeWidth =
        parseFloat(firstVisual.getAttribute("stroke-width") ?? "0") || 0;
      const hasStroke = stroke !== "" && stroke !== "none" && strokeWidth > 0;

      const isFullCanvas =
        Math.abs(rx - canvasX) <= 1 &&
        Math.abs(ry - canvasY) <= 1 &&
        Math.abs(rw - canvasW) <= 1 &&
        Math.abs(rh - canvasH) <= 1;

      // 最背面にあり、キャンバス全体サイズで枠線がない（または背景専用の）矩形なら除去
      if (isFullCanvas && !hasStroke) {
        firstVisual.remove();
      }
    }
  }

  // 4. <mask> / <clipPath> / <pattern> / <linearGradient> / <radialGradient> 要素と参照属性を除去
  for (const unsupportedEl of Array.from(
    root.querySelectorAll(
      "mask, clipPath, pattern, linearGradient, radialGradient",
    ),
  )) {
    unsupportedEl.remove();
  }
  for (const maskedEl of Array.from(
    root.querySelectorAll("[mask], [clip-path]"),
  )) {
    maskedEl.removeAttribute("mask");
    maskedEl.removeAttribute("clip-path");
  }

  // 5. <g> 内に散在する <marker> をルートの <defs> へ集約
  const markers = Array.from(root.querySelectorAll("marker"));
  if (markers.length) {
    let defs = root.querySelector("defs");
    if (!defs) {
      defs = doc.createElementNS(SVG_NS, "defs");
      root.insertBefore(defs, root.firstChild);
    }
    for (const marker of markers) {
      defs.appendChild(marker);
    }
  }

  // 5.5. <tspan> 等の子要素を持つ <text> を単一行の <text> 群へフラット化
  for (const textEl of Array.from(root.querySelectorAll("text"))) {
    if (textEl.children.length === 0) continue;

    const tspans = Array.from(textEl.querySelectorAll("tspan"));
    if (!tspans.length) {
      textEl.textContent = textEl.textContent ?? "";
      continue;
    }

    let curX = parseFloat(textEl.getAttribute("x") ?? "0") || 0;
    let curY = parseFloat(textEl.getAttribute("y") ?? "0") || 0;
    const baseFontSize =
      parseFloat(textEl.getAttribute("font-size") ?? "16") || 16;
    const generatedTexts: SVGTextElement[] = [];

    for (const tspan of tspans) {
      const content = tspan.textContent ?? "";
      const tx = tspan.getAttribute("x");
      const ty = tspan.getAttribute("y");
      const dx = parseFloat(tspan.getAttribute("dx") ?? "0") || 0;
      const dyRaw = tspan.getAttribute("dy");

      if (tx !== null) curX = parseFloat(tx) || 0;
      curX += dx;

      if (ty !== null) {
        curY = parseFloat(ty) || 0;
      }
      if (dyRaw !== null) {
        const dyVal = dyRaw.endsWith("em")
          ? (parseFloat(dyRaw) || 0) * baseFontSize
          : parseFloat(dyRaw) || 0;
        curY += dyVal;
      }

      if (!content.trim()) continue;

      const clone = textEl.cloneNode(false) as SVGTextElement;
      clone.setAttribute("x", String(curX));
      clone.setAttribute("y", String(curY));
      clone.textContent = content;

      for (const prop of PRESENTATION_PROPS) {
        if (tspan.hasAttribute(prop)) {
          clone.setAttribute(prop, tspan.getAttribute(prop)!);
        }
      }
      if (tspan.hasAttribute("class")) {
        const parentCls = clone.getAttribute("class") ?? "";
        clone.setAttribute(
          "class",
          `${parentCls} ${tspan.getAttribute("class")}`.trim(),
        );
      }

      generatedTexts.push(clone);
    }

    if (generatedTexts.length) {
      textEl.replaceWith(...generatedTexts);
    } else {
      textEl.remove();
    }
  }

  // 6. <text> 要素のフォント名・太字の正規化（テキスト内容と太さに応じて登録済みフォントを自動選択）
  for (const textEl of Array.from(root.querySelectorAll("text"))) {
    const cls = textEl.getAttribute("class") ?? "";
    const ff = textEl.getAttribute("font-family") ?? "";
    const textContent = textEl.textContent ?? "";

    if (cls.includes("bold") && !textEl.hasAttribute("font-weight")) {
      textEl.setAttribute("font-weight", "700");
    }
    const weight: 400 | 700 =
      textEl.getAttribute("font-weight") === "700" ? 700 : 400;

    const resolved = resolveFontFamily(textContent, ff, weight);
    textEl.setAttribute("font-family", resolved);
  }

  // 7. ホワイトリスト外の非対応属性（class, pointer-events, shape-rendering, data-* 等）を一括削除
  for (const el of Array.from(root.querySelectorAll("*"))) {
    for (const attr of Array.from(el.attributes)) {
      if (!ALLOWED_ATTRS.has(attr.name)) {
        el.removeAttribute(attr.name);
      }
    }
  }

  return new XMLSerializer().serializeToString(root);
}
