import { createEffect, onSettled, createSignal } from "solid-js";
import type { EditorStore } from "../state/editorStore";

const SVG_NS = "http://www.w3.org/2000/svg";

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
    mode: "translate" | "scale";
    pointerId: number;
    start: DOMPoint;
    clientX: number;
    clientY: number;
    bounds: { x: number; y: number; width: number; height: number };
    ids: string[];
    dx: number;
    dy: number;
    scale: number;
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
    if (!gesture?.moved) return box;
    if (gesture.mode === "translate") {
      return { ...box, x: box.x + gesture.dx, y: box.y + gesture.dy };
    }
    return {
      x: gesture.bounds.x + (box.x - gesture.bounds.x) * gesture.scale,
      y: gesture.bounds.y + (box.y - gesture.bounds.y) * gesture.scale,
      width: box.width * gesture.scale,
      height: box.height * gesture.scale,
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

    const handleSize = 8 / currentZoom;
    const handle = document.createElementNS(SVG_NS, "rect");
    handle.setAttribute(
      "x",
      String(current.x + current.width - handleSize / 2),
    );
    handle.setAttribute(
      "y",
      String(current.y + current.height - handleSize / 2),
    );
    handle.setAttribute("width", String(handleSize));
    handle.setAttribute("height", String(handleSize));
    handle.setAttribute("class", "selection-handle");
    handle.setAttribute("data-resize-handle", "true");
    overlayGroup.append(handle);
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
      const next = Math.max(0.1, Math.min(4, Number((current * factor).toFixed(2))));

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
    const isResize = target.getAttribute("data-resize-handle") === "true";

    if (!isResize) {
      const hit =
        target.closest("[data-object-id]")?.getAttribute("data-object-id") ??
        null;
      if (!hit) {
        if (!e.shiftKey) props.store.selectObject(null);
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

    e.preventDefault();
    slideSurface.setPointerCapture(e.pointerId);
    gesture = {
      mode: isResize ? "scale" : "translate",
      pointerId: e.pointerId,
      start: pt,
      clientX: e.clientX,
      clientY: e.clientY,
      bounds,
      ids: [...latestState.selectedIds],
      dx: 0,
      dy: 0,
      scale: 1,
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
    gesture.dx = pt.x - gesture.start.x;
    gesture.dy = pt.y - gesture.start.y;

    if (gesture.mode === "scale") {
      const { width, height } = gesture.bounds;
      const denom = width * width + height * height;
      if (!denom) return;
      gesture.scale = Math.max(
        0.02,
        Math.min(100, 1 + (gesture.dx * width + gesture.dy * height) / denom),
      );
    }

    const transform =
      gesture.mode === "translate"
        ? `translate(${gesture.dx} ${gesture.dy})`
        : `translate(${gesture.bounds.x} ${gesture.bounds.y}) scale(${gesture.scale}) translate(${-gesture.bounds.x} ${-gesture.bounds.y})`;

    for (const id of gesture.ids) {
      elementMap.get(id)?.setAttribute("transform", transform);
    }
    drawSelection(latestState.selectedIds, zoomScale());
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const completed = gesture;
    if (slideSurface.hasPointerCapture(e.pointerId)) {
      slideSurface.releasePointerCapture(e.pointerId);
    }
    gesture = null;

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
    } else {
      props.store.edit([
        {
          type: "scale",
          ids: completed.ids,
          originX: completed.bounds.x,
          originY: completed.bounds.y,
          scale: completed.scale,
        },
      ]);
    }
  };

  return (
    <div ref={scrollContainer} class="canvas-scroll">
      <div class="slide-mat">
        <div
          ref={slideSurface}
          class="slide-surface"
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        />
      </div>
    </div>
  );
}
