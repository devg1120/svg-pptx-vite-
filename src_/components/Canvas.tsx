import { createEffect, onSettled, createSignal } from 'solid-js';
import type { EditorStore } from '../state/editorStore';

//const SVG_NS = 'http://w3.org';
const SVG_NS = 'http://www.w3.org/2000/svg';

export default function Canvas(props: { store: EditorStore }) {
  let scrollContainer!: HTMLDivElement;
  let slideSurface!: HTMLDivElement;

  const [zoomScale, setZoomScale] = createSignal(1);
  let svgRoot: SVGSVGElement | null = null;
  let overlayGroup: SVGGElement | null = null;
  const elementMap = new Map<string, SVGGraphicsElement>();
  const boxMap = new Map<string, { x: number; y: number; width: number; height: number }>();

  let gesture: {
    mode: 'translate' | 'scale';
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

  const resizeCanvas = () => {
    const scene = props.store.doc()?.scene;
    if (!scene || !scrollContainer || !slideSurface) return;
    const mode = props.store.zoom();
    let z = 1;
    if (mode === 'fit') {
      const style = getComputedStyle(scrollContainer);
      const availW = scrollContainer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const availH = scrollContainer.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      z = Math.max(0.03, Math.min(availW / scene.width, availH / scene.height));
    } else {
      z = Number(mode);
    }
    setZoomScale(z);
    slideSurface.style.width = `${scene.width * z}px`;
    slideSurface.style.height = `${scene.height * z}px`;
    drawSelection();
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

  const getSelectionBounds = () => {
    const list = [...props.store.selectedIds()].map(id => boxMap.get(id)).filter(Boolean) as {
      x: number; y: number; width: number; height: number;
    }[];
    if (!list.length) return null;
    const x = Math.min(...list.map(b => b.x));
    const y = Math.min(...list.map(b => b.y));
    return {
      x,
      y,
      width: Math.max(...list.map(b => b.x + b.width)) - x,
      height: Math.max(...list.map(b => b.y + b.height)) - y,
    };
  };

  const transformBox = (box: { x: number; y: number; width: number; height: number }) => {
    if (!gesture?.moved) return box;
    if (gesture.mode === 'translate') {
      return { ...box, x: box.x + gesture.dx, y: box.y + gesture.dy };
    }
    return {
      x: gesture.bounds.x + (box.x - gesture.bounds.x) * gesture.scale,
      y: gesture.bounds.y + (box.y - gesture.bounds.y) * gesture.scale,
      width: box.width * gesture.scale,
      height: box.height * gesture.scale,
    };
  };

  const drawSelection = () => {
    if (!overlayGroup) return;
    overlayGroup.replaceChildren();
    const bounds = getSelectionBounds();
    if (!bounds) return;

    const current = transformBox(bounds);
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(current.x));
    rect.setAttribute('y', String(current.y));
    rect.setAttribute('width', String(current.width));
    rect.setAttribute('height', String(current.height));
    rect.setAttribute('class', 'selection-outline');
    overlayGroup.append(rect);

    const handleSize = 8 / zoomScale();
    const handle = document.createElementNS(SVG_NS, 'rect');
    handle.setAttribute('x', String(current.x + current.width - handleSize / 2));
    handle.setAttribute('y', String(current.y + current.height - handleSize / 2));
    handle.setAttribute('width', String(handleSize));
    handle.setAttribute('height', String(handleSize));
    handle.setAttribute('class', 'selection-handle');
    handle.setAttribute('data-resize-handle', 'true');
    overlayGroup.append(handle);
  };

  // SVGプレビュー更新時にDOMを構築
 createEffect(
  () => props.store.svgPreview(),
  (rawSvg) => {
    if (!rawSvg || !slideSurface) return;

    const parsed = new DOMParser().parseFromString(rawSvg, 'image/svg+xml');
    const root = parsed.documentElement;
    if (root.localName !== 'svg') return;

    svgRoot = document.importNode(root, true) as unknown as SVGSVGElement;
    elementMap.clear();
    for (const child of Array.from(svgRoot.children)) {
      const id = child.getAttribute('id');
      if (id) {
        elementMap.set(id, child as SVGGraphicsElement);
        child.removeAttribute('id');
        child.setAttribute('data-object-id', id);
      }
    }
    svgRoot.setAttribute('width', '100%');
    svgRoot.setAttribute('height', '100%');
    svgRoot.setAttribute('class', 'scene-projection');

    const overlaySvg = document.createElementNS(SVG_NS, 'svg');
    overlaySvg.setAttribute('viewBox', svgRoot.getAttribute('viewBox') || '');
    overlaySvg.setAttribute('width', '100%');
    overlaySvg.setAttribute('height', '100%');
    overlaySvg.setAttribute('class', 'selection-overlay');
    overlayGroup = document.createElementNS(SVG_NS, 'g');
    overlaySvg.append(overlayGroup);

    slideSurface.replaceChildren(svgRoot, overlaySvg);
    resizeCanvas();
    measureBoxes();
    drawSelection();
  }
);

createEffect(
  () => [props.store.selectedIds(), props.store.zoom()],
  () => {
    resizeCanvas();
  }
);

onSettled(() => {
  const observer = new ResizeObserver(() => {
    if (!gesture) resizeCanvas();
  });
  observer.observe(scrollContainer);
  return () => observer.disconnect();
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
    const isResize = target.getAttribute('data-resize-handle') === 'true';

    if (!isResize) {
      const hit = target.closest('[data-object-id]')?.getAttribute('data-object-id') ?? null;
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

    const bounds = getSelectionBounds();
    if (!bounds) return;

    e.preventDefault();
    slideSurface.setPointerCapture(e.pointerId);
    gesture = {
      mode: isResize ? 'scale' : 'translate',
      pointerId: e.pointerId,
      start: pt,
      clientX: e.clientX,
      clientY: e.clientY,
      bounds,
      ids: [...props.store.selectedIds()],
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
    if (!gesture.moved && Math.hypot(e.clientX - gesture.clientX, e.clientY - gesture.clientY) < 3) return;

    gesture.moved = true;
    gesture.dx = pt.x - gesture.start.x;
    gesture.dy = pt.y - gesture.start.y;

    if (gesture.mode === 'scale') {
      const { width, height } = gesture.bounds;
      const denom = width * width + height * height;
      if (!denom) return;
      gesture.scale = Math.max(0.02, Math.min(100, 1 + (gesture.dx * width + gesture.dy * height) / denom));
    }

    const transform =
      gesture.mode === 'translate'
        ? `translate(${gesture.dx} ${gesture.dy})`
        : `translate(${gesture.bounds.x} ${gesture.bounds.y}) scale(${gesture.scale}) translate(${-gesture.bounds.x} ${-gesture.bounds.y})`;

    for (const id of gesture.ids) {
      elementMap.get(id)?.setAttribute('transform', transform);
    }
    drawSelection();
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const completed = gesture;
    if (slideSurface.hasPointerCapture(e.pointerId)) {
      slideSurface.releasePointerCapture(e.pointerId);
    }
    gesture = null;

    if (!completed.moved) {
      drawSelection();
      return;
    }

    if (completed.mode === 'translate') {
      props.store.edit([{ type: 'translate', ids: completed.ids, dx: completed.dx, dy: completed.dy }]);
    } else {
      props.store.edit([
        {
          type: 'scale',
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
