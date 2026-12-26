const SVG_NS = 'http://www.w3.org/2000/svg';

const PRESENTATION_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
];

function applyCssDeclarations(el: Element, declarations: string, overwrite = false) {
  for (const decl of declarations.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).replace(/!important/gi, '').trim();
    if (PRESENTATION_PROPS.includes(prop) && val) {
      if (overwrite || !el.hasAttribute(prop)) {
        el.setAttribute(prop, val);
      }
    }
  }
}

/**
 * D2 や Figma/Draw.io 等の SVG を svg-pptx-kit が受け入れられる正規化形式へ前処理する
 */
//export function inlineSvgStyles(rawSvg: string, fallbackFontFamily = 'NanumGothic'): string {

export function inlineSvgStyles(
  rawSvg: string,
  resolveFontFamily: (
    text: string,
    currentFamily: string,
    weight: 400 | 700
  ) => string = (_t, ff) => ff || 'NanumGothic'
): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  let root = doc.documentElement;
  if (!root || root.localName !== 'svg') return rawSvg;

  // 1. ネストされた内側 <svg> をルートへ統合（D2 出力対策）
  const innerSvg = root.querySelector('svg');
  if (innerSvg) {
    const innerViewBox = innerSvg.getAttribute('viewBox');
    const innerWidth = innerSvg.getAttribute('width');
    const innerHeight = innerSvg.getAttribute('height');
    if (innerViewBox) root.setAttribute('viewBox', innerViewBox);
    if (innerWidth) root.setAttribute('width', innerWidth);
    if (innerHeight) root.setAttribute('height', innerHeight);

    const children = Array.from(innerSvg.childNodes);
    innerSvg.replaceWith(...children);
  }

  // 2. <style> ブロックのルールを各要素のプレゼンテーション属性へ展開
  const styleElements = Array.from(root.querySelectorAll('style'));
  if (styleElements.length) {
    const cssText = styleElements.map(el => el.textContent ?? '').join('\n');
    const cleanedCss = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const ruleRegex = /([^{}]+)\{([^{}]+)\}/g;
    let match: RegExpExecArray | null;

    while ((match = ruleRegex.exec(cleanedCss)) !== null) {
      const selectorGroup = match[1].trim();
      const declarations = match[2].trim();
      if (!selectorGroup || !declarations || selectorGroup.startsWith('@')) continue;

      for (const rawSelector of selectorGroup.split(',')) {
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
  for (const el of Array.from(root.querySelectorAll('[style]'))) {
    const styleAttr = el.getAttribute('style') ?? '';
    applyCssDeclarations(el, styleAttr, true);
    el.removeAttribute('style');
  }

  // 4. <mask> 要素と mask="..." 参照を除去（非対応要素対策）
  for (const maskEl of Array.from(root.querySelectorAll('mask'))) {
    maskEl.remove();
  }
  for (const maskedEl of Array.from(root.querySelectorAll('[mask]'))) {
    maskedEl.removeAttribute('mask');
  }

  // 5. <g> 内に散在する <marker> をルートの <defs> へ集約
  const markers = Array.from(root.querySelectorAll('marker'));
  if (markers.length) {
    let defs = root.querySelector('defs');
    if (!defs) {
      defs = doc.createElementNS(SVG_NS, 'defs');
      root.insertBefore(defs, root.firstChild);
    }
    for (const marker of markers) {
      defs.appendChild(marker);
    }
  }

  // 6. <text> 要素のフォント名・太字の正規化（テキスト内容に応じて登録済みフォントを自動選択）
   // 6. <text> 要素のフォント名・太字の正規化（テキスト内容と太さに応じて登録済みフォントを自動選択）
  for (const textEl of Array.from(root.querySelectorAll('text'))) {
    const cls = textEl.getAttribute('class') ?? '';
    const ff = textEl.getAttribute('font-family') ?? '';
    const textContent = textEl.textContent ?? '';

    if (cls.includes('bold') && !textEl.hasAttribute('font-weight')) {
      textEl.setAttribute('font-weight', '700');
    }
    const weight: 400 | 700 =
      textEl.getAttribute('font-weight') === '700' ? 700 : 400;

    const resolved = resolveFontFamily(textContent, ff, weight);
    textEl.setAttribute('font-family', resolved);
  }


  // 7. class 属性と data-* 属性をクリーンアップ
  for (const el of Array.from(root.querySelectorAll('[class]'))) {
    el.removeAttribute('class');
  }

  return new XMLSerializer().serializeToString(root);
}
