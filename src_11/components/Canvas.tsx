import { createEffect, onSettled, createSignal } from "solid-js";
import type { EditorStore } from "../state/editorStore";

const SVG_NS = "http://www.w3.org/2000/svg";

type HandleDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLE_CURSORS: Record<HandleDir, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

export default function Canvas(props: { store: EditorStore }) {
  let scrollContainer!: HTMLDivElement;
  let slideSurface!: HTMLDivElement;

  const [zoomScale, setZoomScale] = createSignal(1);
  let svgRoot: SVGSVGElement | null = null;
  let overlayGroup: SVGGElement | null = null;
  const elementMap = new Map<string, SVGGraphicsElement>();
  const boxMap = new Map<
    string,
    { x: number; y: number; width: number; height: number }
  >();

  let latestState = {
    scene: null as any,
    zoom: "fit",
    selectedIds: new Set<string>(),
  };

  let gesture: {
    mode: "translate" | "scale" | "marquee";
    handleDir?: HandleDir;
    pointerId: number;
    start: DOMPoint;
    current: DOMPoint;
    clientX: number;
    clientY: number;
    bounds: { x: number; y: number; width: number; height: number };
    ids: string[];
    initialSelected: Set<string>;
    dx: number;
    dy: number;
    originX: number;
    originY: number;
    scaleX: number;
    scaleY: number;
    uniform: boolean;
    moved: boolean;
  } | null = null;

  const getSelectionBounds = (selectedIds: Set<string>) => {
    const list = [...selectedIds]
      .map((id) => boxMap.get(id))
      .filter(Boolean) as {
      x: number;
      y: number;
      width: number;
      height: number;
    }[];
    if (!list.length) return null;
    const x = Math.min(...list.map((b) => b.x));
    const y = Math.min(...list.map((b) => b.y));
    return {
      x,
      y,
      width: Math.max(...list.map((b) => b.x + b.width)) - x,
      height: Math.max(...list.map((b) => b.y + b.height)) - y,
    };
  };

  const transformBox = (box: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => {
    if (!gesture?.moved || gesture.mode === "marquee") return box;
    if (gesture.mode === "translate") {
      return { ...box, x: box.x + gesture.dx, y: box.y + gesture.dy };
    }
    return {
      x: gesture.originX + (box.x - gesture.originX) * gesture.scaleX,
      y: gesture.originY + (box.y - gesture.originY) * gesture.scaleY,
      width: box.width * gesture.scaleX,
      height: box.height * gesture.scaleY,
    };
  };

  const drawSelection = (selectedIds: Set<string>, currentZoom: number) => {
    if (!overlayGroup) return;
    overlayGroup.replaceChildren();
    const bounds = getSelectionBounds(selectedIds);
    if (!bounds) return;

    const current = transformBox(bounds);
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", String(current.x));
    rect.setAttribute("y", String(current.y));
    rect.setAttribute("width", String(current.width));
    rect.setAttribute("height", String(current.height));
    rect.setAttribute("class", "selection-outline");
    overlayGroup.append(rect);

    const hs = 8 / currentZoom;
    const half = hs / 2;
    const x0 = current.x;
    const xMid = current.x + current.width / 2;
    const x1 = current.x + current.width;
    const y0 = current.y;
    const yMid = current.y + current.height / 2;
    const y1 = current.y + current.height;

    const handles: { dir: HandleDir; cx: number; cy: number }[] = [
      { dir: "nw", cx: x0, cy: y0 },
      { dir: "n", cx: xMid, cy: y0 },
      { dir: "ne", cx: x1, cy: y0 },
      { dir: "e", cx: x1, cy: yMid },
      { dir: "se", cx: x1, cy: y1 },
      { dir: "s", cx: xMid, cy: y1 },
      { dir: "sw", cx: x0, cy: y1 },
      { dir: "w", cx: x0, cy: yMid },
    ];

    for (const h of handles) {
      const handle = document.createElementNS(SVG_NS, "rect");
      handle.setAttribute("x", String(h.cx - half));
      handle.setAttribute("y", String(h.cy - half));
      handle.setAttribute("width", String(hs));
      handle.setAttribute("height", String(hs));
      handle.setAttribute("class", "selection-handle");
      handle.setAttribute("data-resize-handle", h.dir);
      handle.style.cursor = HANDLE_CURSORS[h.dir];
      overlayGroup.append(handle);
    }
  };

  const drawMarquee = () => {
    if (!overlayGroup || !gesture || gesture.mode !== "marquee") return;
    overlayGroup.replaceChildren();
    const x = Math.min(gesture.start.x, gesture.current.x);
    const y = Math.min(gesture.start.y, gesture.current.y);
    const width = Math.abs(gesture.current.x - gesture.start.x);
    const height = Math.abs(gesture.current.y - gesture.start.y);

    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", String(x));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", String(width));
    rect.setAttribute("height", String(height));
    rect.setAttribute("class", "marquee-selection");
    overlayGroup.append(rect);
  };
  const resizeCanvas = (
    scene: any,
    mode: string,
    selectedIds: Set<string>,
  ) => {
    if (!scene || !scrollContainer || !slideSurface) return;
    let z = 1;
    if (mode === "fit") {
      const style = getComputedStyle(scrollContainer);
      const availW =
        scrollContainer.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      const availH =
        scrollContainer.clientHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom);
      // コンテナ計測前の 0px を防ぐ
      if (availW > 50 && availH > 50) {
        z = Math.max(
          0.03,
          Math.min(availW / scene.width, availH / scene.height),
        );
      } else {
        z = 0.8;
      }
    } else {
      z = Number(mode);
    }
    setZoomScale(z);
    slideSurface.style.width = `${scene.width * z}px`;
    slideSurface.style.height = `${scene.height * z}px`;
    drawSelection(selectedIds, z);
  };

  const measureBoxes = () => {
    boxMap.clear();
    for (const [id, el] of elementMap) {
      try {
        const b = el.getBBox();
        if ([b.x, b.y, b.width, b.height].every(Number.isFinite)) {
          boxMap.set(id, { x: b.x, y: b.y, width: b.width, height: b.height });
        }
      } catch {
        // 計測不能な要素はスキップ
      }
    }
  };

  // シーンデータ更新時に正しい SVG 名前空間で DOM を直接構築
  createEffect(
    () => props.store.doc()?.scene,
    (scene) => {
      if (!scene || !slideSurface) return;

      svgRoot = document.createElementNS(SVG_NS, "svg");
      svgRoot.setAttribute("xmlns", SVG_NS);
      svgRoot.setAttribute("viewBox", `0 0 ${scene.width} ${scene.height}`);
      svgRoot.setAttribute("width", "100%");
      svgRoot.setAttribute("height", "100%");
      svgRoot.setAttribute("class", "scene-projection");

      const defs = document.createElementNS(SVG_NS, "defs");
      svgRoot.append(defs);

      elementMap.clear();

      for (const node of scene.nodes) {
        if (node.kind === "path") {
          const path = document.createElementNS(SVG_NS, "path");
          path.setAttribute("data-object-id", node.id);
          path.setAttribute(
            "d",
            node.commands.map((c: any) => c.join(" ")).join(" "),
          );
          if (node.fill) {
            path.setAttribute("fill", `#${node.fill.color}`);
            path.setAttribute("fill-opacity", String(node.fill.opacity));
          } else {
            path.setAttribute("fill", "none");
          }
          if (node.stroke) {
            path.setAttribute("stroke", `#${node.stroke.color}`);
            path.setAttribute("stroke-opacity", String(node.stroke.opacity));
            path.setAttribute("stroke-width", String(node.stroke.width));
            path.setAttribute("stroke-linecap", node.stroke.linecap);
            path.setAttribute("stroke-linejoin", node.stroke.linejoin);
            path.setAttribute(
              "stroke-miterlimit",
              String(node.stroke.miterlimit),
            );
            if (node.stroke.dash) {
              path.setAttribute("stroke-dasharray", node.stroke.dash.join(" "));
            }
          }

          if (node.shadow) {
            const filterId = `shadow-${node.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
            const filter = document.createElementNS(SVG_NS, "filter");
            filter.setAttribute("id", filterId);
            filter.setAttribute("x", "-30%");
            filter.setAttribute("y", "-30%");
            filter.setAttribute("width", "160%");
            filter.setAttribute("height", "160%");

            const rad = ((node.shadow.angle ?? 45) * Math.PI) / 180;
            const dx = Math.cos(rad) * node.shadow.distance;
            const dy = Math.sin(rad) * node.shadow.distance;

            const feDrop = document.createElementNS(SVG_NS, "feDropShadow");
            feDrop.setAttribute("dx", String(Number(dx.toFixed(2))));
            feDrop.setAttribute("dy", String(Number(dy.toFixed(2))));
            feDrop.setAttribute(
              "stdDeviation",
              String(Number((node.shadow.blur / 2).toFixed(2))),
            );
            feDrop.setAttribute("flood-color", `#${node.shadow.color}`);
            feDrop.setAttribute("flood-opacity", String(node.shadow.opacity));

            filter.append(feDrop);
            defs.append(filter);
            path.setAttribute("filter", `url(#${filterId})`);
          }

          svgRoot.append(path);
          elementMap.set(node.id, path);
        } else if (node.kind === "text") {
          const text = document.createElementNS(SVG_NS, "text");
          text.setAttribute("data-object-id", node.id);
          text.setAttribute("x", String(node.x));
          text.setAttribute("y", String(node.y));
          text.setAttribute("font-family", node.fontFamily);
          text.setAttribute("font-size", String(node.fontSize));
          text.setAttribute("font-weight", String(node.fontWeight));
          text.setAttribute("font-style", node.fontStyle);
          text.setAttribute("text-anchor", node.anchor);
          text.setAttribute("xml:space", "preserve");
          text.setAttribute("fill", `#${node.fill.color}`);
          text.setAttribute("fill-opacity", String(node.fill.opacity));
          text.textContent = node.text;
          svgRoot.append(text);
          elementMap.set(node.id, text);
        }
      }

      const overlaySvg = document.createElementNS(SVG_NS, "svg");
      overlaySvg.setAttribute("viewBox", `0 0 ${scene.width} ${scene.height}`);
      overlaySvg.setAttribute("width", "100%");
      overlaySvg.setAttribute("height", "100%");
      overlaySvg.setAttribute("class", "selection-overlay");
      overlayGroup = document.createElementNS(SVG_NS, "g");
      overlaySvg.append(overlayGroup);

      slideSurface.replaceChildren(svgRoot, overlaySvg);
      measureBoxes();

      document.fonts.ready.then(() => {
        requestAnimationFrame(() => {
          measureBoxes();
        });
      });
    },
  );
  // シーン・選択状態・ズーム倍率の更新に応じてサイズと選択枠を再描画
  createEffect(
    () => ({
      scene: props.store.doc()?.scene,
      selectedIds: props.store.selectedIds(),
      zoom: props.store.zoom(),
    }),
    (state) => {
      latestState = state;
      resizeCanvas(state.scene, state.zoom, state.selectedIds);
    },
  );

  onSettled(() => {
    const observer = new ResizeObserver(() => {
      if (!gesture) {
        resizeCanvas(
          latestState.scene,
          latestState.zoom,
          latestState.selectedIds,
        );
      }
    });
    observer.observe(scrollContainer);

    const onWheel = (e: WheelEvent) => {
      if (props.store.busy() || !props.store.doc()?.scene) return;
      e.preventDefault();

      const current = zoomScale();
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      const next = Math.max(
        0.1,
        Math.min(4, Number((current * factor).toFixed(2))),
      );

      props.store.setZoom(String(next));
    };

    scrollContainer.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      observer.disconnect();
      scrollContainer.removeEventListener("wheel", onWheel);
    };
  });

  const pointFromEvent = (e: PointerEvent) => {
    const matrix = svgRoot?.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  };

  const onPointerDown = (e: PointerEvent) => {
    if (props.store.busy() || !svgRoot || e.button !== 0 || gesture) return;
    const pt = pointFromEvent(e);
    if (!pt) return;

    const target = e.target as Element;
    const handleAttr = target.getAttribute("data-resize-handle") as HandleDir | null;

    if (!handleAttr) {
      const hit =
        target.closest("[data-object-id]")?.getAttribute("data-object-id") ??
        null;
      if (!hit) {
        const base = e.shiftKey
          ? new Set(latestState.selectedIds)
          : new Set<string>();
        if (!e.shiftKey) props.store.selectObject(null);
        e.preventDefault();
        scrollContainer.setPointerCapture(e.pointerId);
        gesture = {
          mode: "marquee",
          pointerId: e.pointerId,
          start: pt,
          current: pt,
          clientX: e.clientX,
          clientY: e.clientY,
          bounds: { x: pt.x, y: pt.y, width: 0, height: 0 },
          ids: [],
          initialSelected: base,
          dx: 0,
          dy: 0,
          originX: pt.x,
          originY: pt.y,
          scaleX: 1,
          scaleY: 1,
          uniform: false,
          moved: false,
        };
        return;
      }
      if (e.shiftKey) {
        props.store.selectObject(hit, true);
      } else if (!props.store.selectedIds().has(hit)) {
        props.store.selectObject(hit, false);
      }
    }

    const bounds = getSelectionBounds(latestState.selectedIds);
    if (!bounds) return;

    // ドラッグ方向に応じた固定点（反対側の角・辺）を計算
    let originX = bounds.x;
    let originY = bounds.y;
    if (handleAttr) {
      if (handleAttr.includes("w")) originX = bounds.x + bounds.width;
      if (handleAttr.includes("n")) originY = bounds.y + bounds.height;
    }

    e.preventDefault();
    scrollContainer.setPointerCapture(e.pointerId);
    gesture = {
      mode: handleAttr ? "scale" : "translate",
      handleDir: handleAttr ?? undefined,
      pointerId: e.pointerId,
      start: pt,
      current: pt,
      clientX: e.clientX,
      clientY: e.clientY,
      bounds,
      ids: [...latestState.selectedIds],
      initialSelected: new Set(latestState.selectedIds),
      dx: 0,
      dy: 0,
      originX,
      originY,
      scaleX: 1,
      scaleY: 1,
      uniform: false,
      moved: false,
    };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const pt = pointFromEvent(e);
    if (!pt) return;
    if (
      !gesture.moved &&
      Math.hypot(e.clientX - gesture.clientX, e.clientY - gesture.clientY) < 3
    )
      return;

    gesture.moved = true;
    gesture.current = pt;

    if (gesture.mode === "marquee") {
      drawMarquee();
      return;
    }

    gesture.dx = pt.x - gesture.start.x;
    gesture.dy = pt.y - gesture.start.y;

    if (gesture.mode === "scale" && gesture.handleDir) {
      const dir = gesture.handleDir;
      const { width, height } = gesture.bounds;
      const minSize = 4;

      let sx = 1;
      let sy = 1;

      if (dir.includes("e") && width > 0) {
        sx = Math.max(minSize / width, Math.min(100, (width + gesture.dx) / width));
      } else if (dir.includes("w") && width > 0) {
        sx = Math.max(minSize / width, Math.min(100, (width - gesture.dx) / width));
      }

      if (dir.includes("s") && height > 0) {
        sy = Math.max(minSize / height, Math.min(100, (height + gesture.dy) / height));
      } else if (dir.includes("n") && height > 0) {
        sy = Math.max(minSize / height, Math.min(100, (height - gesture.dy) / height));
      }

      const isCorner =
        (dir.includes("n") || dir.includes("s")) &&
        (dir.includes("e") || dir.includes("w"));

      if (isCorner && e.shiftKey) {
        const s = Math.max(sx, sy);
        sx = s;
        sy = s;
        gesture.uniform = true;
      } else {
        gesture.uniform = isCorner && Math.abs(sx - sy) < 1e-4;
      }

      gesture.scaleX = sx;
      gesture.scaleY = sy;
    }

    const transform =
      gesture.mode === "translate"
        ? `translate(${gesture.dx} ${gesture.dy})`
        : `translate(${gesture.originX} ${gesture.originY}) scale(${gesture.scaleX} ${gesture.scaleY}) translate(${-gesture.originX} ${-gesture.originY})`;

    for (const id of gesture.ids) {
      elementMap.get(id)?.setAttribute("transform", transform);
    }
    drawSelection(latestState.selectedIds, zoomScale());
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const completed = gesture;
    if (scrollContainer.hasPointerCapture(e.pointerId)) {
      scrollContainer.releasePointerCapture(e.pointerId);
    }
    gesture = null;

    if (completed.mode === "marquee") {
      if (!completed.moved) {
        drawSelection(latestState.selectedIds, zoomScale());
        return;
      }

      const selX = Math.min(completed.start.x, completed.current.x);
      const selY = Math.min(completed.start.y, completed.current.y);
      const selW = Math.abs(completed.current.x - completed.start.x);
      const selH = Math.abs(completed.current.y - completed.start.y);

      const nextSelected = new Set<string>(completed.initialSelected);
      for (const [id, box] of boxMap) {
        const intersects =
          box.x <= selX + selW &&
          box.x + box.width >= selX &&
          box.y <= selY + selH &&
          box.y + box.height >= selY;
        if (intersects) {
          nextSelected.add(id);
        }
      }

      props.store.selectObject(null);
      for (const id of nextSelected) {
        props.store.selectObject(id, true);
      }
      drawSelection(nextSelected, zoomScale());
      return;
    }

    if (!completed.moved) {
      drawSelection(latestState.selectedIds, zoomScale());
      return;
    }

    if (completed.mode === "translate") {
      props.store.edit([
        {
          type: "translate",
          ids: completed.ids,
          dx: completed.dx,
          dy: completed.dy,
        },
      ]);
    } else if (completed.uniform) {
      props.store.edit([
        {
          type: "scale",
          ids: completed.ids,
          originX: completed.originX,
          originY: completed.originY,
          scale: completed.scaleX,
        },
      ]);
    } else {
      props.store.edit([
        {
          type: "scaleXY",
          ids: completed.ids,
          originX: completed.originX,
          originY: completed.originY,
          scaleX: completed.scaleX,
          scaleY: completed.scaleY,
        },
      ]);
    }
  };

  return (
    <div
      ref={scrollContainer}
      class="canvas-scroll"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      <div class="slide-mat">
        <div ref={slideSurface} class="slide-surface" tabIndex={0} />
      </div>
    </div>
  );
}
