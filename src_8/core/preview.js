const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const num = (n) => Number(n.toFixed(8));
/** Diagnostic SVG from the normalized scene. This is NOT a PowerPoint renderer. */
export function sceneToSvg(scene) {
  const body = scene.nodes
    .map((node) => {
      const fill = node.fill
        ? `fill="#${node.fill.color}" fill-opacity="${node.fill.opacity}"`
        : 'fill="none"';
      if (node.kind === "path") {
        const stroke = node.stroke
          ? ` stroke="#${node.stroke.color}" stroke-opacity="${node.stroke.opacity}" stroke-width="${num(node.stroke.width)}" stroke-linecap="${node.stroke.linecap}" stroke-linejoin="${node.stroke.linejoin}" stroke-miterlimit="${node.stroke.miterlimit}"${node.stroke.dash ? ` stroke-dasharray="${node.stroke.dash.map(num).join(" ")}"` : ""}`
          : "";
        return `<path id="${esc(node.id)}" d="${node.commands.map((c) => c.map((v) => (typeof v === "number" ? num(v) : v)).join(" ")).join(" ")}" ${fill}${stroke}/>`;
      }
      return `<text id="${esc(node.id)}" x="${num(node.x)}" y="${num(node.y)}" font-family="${esc(node.fontFamily)}" font-size="${num(node.fontSize)}" font-weight="${node.fontWeight}" font-style="${node.fontStyle}" text-anchor="${node.anchor}" xml:space="preserve" ${fill}>${esc(node.text)}</text>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(scene.width)}" height="${num(scene.height)}" viewBox="0 0 ${num(scene.width)} ${num(scene.height)}">\n${body}\n</svg>\n`;
}
