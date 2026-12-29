export type PortSide = "top" | "right" | "bottom" | "left";
export type ConnectorStyle = "straight" | "elbow";

export interface ConnectorEndpoint {
  nodeId: string | null; // null の場合は自由座標に配置
  port: PortSide;
  x: number;
  y: number;
}

export interface ConnectorRecord {
  id: string;
  style: ConnectorStyle;
  start: ConnectorEndpoint;
  end: ConnectorEndpoint;
}

export interface BoxBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// 図形のバウンディングボックスから上下左右の4接続ポート座標を計算
export function getNodePorts(
  box: BoxBounds,
): Record<PortSide, { x: number; y: number }> {
  return {
    top: { x: box.x + box.width / 2, y: box.y },
    right: { x: box.x + box.width, y: box.y + box.height / 2 },
    bottom: { x: box.x + box.width / 2, y: box.y + box.height },
    left: { x: box.x, y: box.y + box.height / 2 },
  };
}

// 指定座標から最も近い図形ポートを threshold 以内で検索
export function findNearestPort(
  pt: { x: number; y: number },
  boxes: Map<string, BoxBounds>,
  excludeIds: Set<string>,
  threshold = 22,
): { nodeId: string; port: PortSide; x: number; y: number } | null {
  let best: {
    nodeId: string;
    port: PortSide;
    x: number;
    y: number;
    dist: number;
  } | null = null;

  for (const [nodeId, box] of boxes.entries()) {
    if (excludeIds.has(nodeId)) continue;
    const ports = getNodePorts(box);
    for (const side of ["top", "right", "bottom", "left"] as PortSide[]) {
      const p = ports[side];
      const dist = Math.hypot(pt.x - p.x, pt.y - p.y);
      if (dist <= threshold && (!best || dist < best.dist)) {
        best = { nodeId, port: side, x: p.x, y: p.y, dist };
      }
    }
  }

  return best
    ? { nodeId: best.nodeId, port: best.port, x: best.x, y: best.y }
    : null;
}

// ポートの向きに応じた外向き単位ベクトル
function sideDir(side: PortSide): [number, number] {
  switch (side) {
    case "top":
      return [0, -1];
    case "right":
      return [1, 0];
    case "bottom":
      return [0, 1];
    case "left":
      return [-1, 0];
  }
}

// 直線またはカギ線（直角折れ線）の経由点リストを生成（近接配置・全16パターン完全回避）
export function computeConnectorPoints(
  start: ConnectorEndpoint,
  end: ConnectorEndpoint,
  style: ConnectorStyle,
  startBox?: BoxBounds | null,
  endBox?: BoxBounds | null,
): [number, number][] {
  const sx = start.x;
  const sy = start.y;
  const ex = end.x;
  const ey = end.y;

  if (style === "straight") {
    return [
      [sx, sy],
      [ex, ey],
    ];
  }

  const baseMargin = 24;
  const minMargin = 6;
  const [sdx, sdy] = sideDir(start.port);
  const [edx, edy] = sideDir(end.port);

  // 相手図形に突き刺さらないよう脱出距離 margin1 / margin2 を自動調整
  const calcSafeMargin = (
    px: number,
    py: number,
    dx: number,
    dy: number,
    otherBox?: BoxBounds | null,
  ) => {
    if (!otherBox || otherBox.width <= 0 || otherBox.height <= 0) {
      return baseMargin;
    }
    const pad = 4;
    const oLeft = otherBox.x - pad;
    const oRight = otherBox.x + otherBox.width + pad;
    const oTop = otherBox.y - pad;
    const oBottom = otherBox.y + otherBox.height + pad;

    if (dx > 0 && py >= oTop && py <= oBottom && px <= oLeft) {
      return Math.max(minMargin, Math.min(baseMargin, (oLeft - px) * 0.5));
    }
    if (dx < 0 && py >= oTop && py <= oBottom && px >= oRight) {
      return Math.max(minMargin, Math.min(baseMargin, (px - oRight) * 0.5));
    }
    if (dy > 0 && px >= oLeft && px <= oRight && py <= oTop) {
      return Math.max(minMargin, Math.min(baseMargin, (oTop - py) * 0.5));
    }
    if (dy < 0 && px >= oLeft && px <= oRight && py >= oBottom) {
      return Math.max(minMargin, Math.min(baseMargin, (py - oBottom) * 0.5));
    }
    return baseMargin;
  };

  const m1 = calcSafeMargin(sx, sy, sdx, sdy, endBox);
  const m2 = calcSafeMargin(ex, ey, edx, edy, startBox);

  const p1: [number, number] = [sx + sdx * m1, sy + sdy * m1];
  const p2: [number, number] = [ex + edx * m2, ey + edy * m2];

  // 障害物となる2つの図形の外枠（実寸 + わずかな余白）
  const pad = 6;
  const sRect =
    startBox && startBox.width > 0 && startBox.height > 0
      ? {
          left: startBox.x - pad,
          right: startBox.x + startBox.width + pad,
          top: startBox.y - pad,
          bottom: startBox.y + startBox.height + pad,
        }
      : null;

  const eRect =
    endBox && endBox.width > 0 && endBox.height > 0
      ? {
          left: endBox.x - pad,
          right: endBox.x + endBox.width + pad,
          top: endBox.y - pad,
          bottom: endBox.y + endBox.height + pad,
        }
      : null;

  const boxes = [sRect, eRect].filter(Boolean) as {
    left: number;
    right: number;
    top: number;
    bottom: number;
  }[];

  const hitsRect = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    b: { left: number; right: number; top: number; bottom: number },
  ) => {
    const minX = Math.min(ax, bx);
    const maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by);
    const maxY = Math.max(ay, by);
    const eps = 0.5;
    if (Math.abs(ay - by) < eps) {
      return (
        ay > b.top + eps &&
        ay < b.bottom - eps &&
        maxX > b.left + eps &&
        minX < b.right - eps
      );
    }
    if (Math.abs(ax - bx) < eps) {
      return (
        ax > b.left + eps &&
        ax < b.right - eps &&
        maxY > b.top + eps &&
        minY < b.bottom - eps
      );
    }
    return false;
  };

  // 全区間（始点脱出・中間・終点進入）が図形を貫通しないか厳密チェック
  const validateRoute = (
    midPts: [number, number][],
  ): [number, number][] | null => {
    const full: [number, number][] = [[sx, sy], p1, ...midPts, p2, [ex, ey]];

    // 始点ポートからの脱出線分 [sx, sy] -> p1 が相手図形(eRect)に刺さっていないか
    if (eRect && hitsRect(sx, sy, p1[0], p1[1], eRect)) return null;
    // 終点ポートへの進入線分 p2 -> [ex, ey] が相手図形(sRect)に刺さっていないか
    if (sRect && hitsRect(p2[0], p2[1], ex, ey, sRect)) return null;

    // 中間ルート全体がどちらの図形も横切らないか
    for (let i = 1; i < full.length - 2; i++) {
      for (const b of boxes) {
        if (hitsRect(full[i][0], full[i][1], full[i + 1][0], full[i + 1][1], b)) {
          return null;
        }
      }
    }
    return full;
  };

  const routeLength = (pts: [number, number][]) => {
    let len = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    }
    return len;
  };

  const candX = new Set<number>([p1[0], p2[0], (p1[0] + p2[0]) / 2]);
  const candY = new Set<number>([p1[1], p2[1], (p1[1] + p2[1]) / 2]);

  for (const b of boxes) {
    candX.add(b.left - 8);
    candX.add(b.right + 8);
    candY.add(b.top - 8);
    candY.add(b.bottom + 8);
  }
  if (boxes.length === 2) {
    candX.add((boxes[0].right + boxes[1].left) / 2);
    candX.add((boxes[1].right + boxes[0].left) / 2);
    candY.add((boxes[0].bottom + boxes[1].top) / 2);
    candY.add((boxes[1].bottom + boxes[0].top) / 2);
  }

  const validRoutes: [number, number][][] = [];

  // パターン1: 1回折れ（L字）
  const rL1 = validateRoute([[p2[0], p1[1]]]);
  if (rL1) validRoutes.push(rL1);
  const rL2 = validateRoute([[p1[0], p2[1]]]);
  if (rL2) validRoutes.push(rL2);

  // パターン2: 2回折れ（コの字 / Z字）
  for (const mx of candX) {
    const r = validateRoute([
      [mx, p1[1]],
      [mx, p2[1]],
    ]);
    if (r) validRoutes.push(r);
  }
  for (const my of candY) {
    const r = validateRoute([
      [p1[0], my],
      [p2[0], my],
    ]);
    if (r) validRoutes.push(r);
  }

  // パターン3: 3回折れ（反対側へ回り込むルート）
  for (const mx of candX) {
    for (const my of candY) {
      const r1 = validateRoute([
        [mx, p1[1]],
        [mx, my],
        [p2[0], my],
      ]);
      if (r1) validRoutes.push(r1);

      const r2 = validateRoute([
        [p1[0], my],
        [mx, my],
        [mx, p2[1]],
      ]);
      if (r2) validRoutes.push(r2);
    }
  }

  let bestRoute: [number, number][];
  if (validRoutes.length > 0) {
    validRoutes.sort((a, b) => routeLength(a) - routeLength(b));
    bestRoute = validRoutes[0];
  } else {
    bestRoute = [[sx, sy], p1, [p1[0], p2[1]], p2, [ex, ey]];
  }

  // 重複点および同一直線上の冗長点を整理
  const cleaned: [number, number][] = [];
  for (const pt of bestRoute) {
    const prev = cleaned.at(-1);
    if (
      prev &&
      Math.abs(prev[0] - pt[0]) < 0.5 &&
      Math.abs(prev[1] - pt[1]) < 0.5
    ) {
      continue;
    }
    const nextPt: [number, number] = [
      Number(pt[0].toFixed(2)),
      Number(pt[1].toFixed(2)),
    ];
    if (cleaned.length >= 2) {
      const a = cleaned[cleaned.length - 2];
      const b = cleaned[cleaned.length - 1];
      const sameX =
        Math.abs(a[0] - b[0]) < 0.5 && Math.abs(b[0] - nextPt[0]) < 0.5;
      const sameY =
        Math.abs(a[1] - b[1]) < 0.5 && Math.abs(b[1] - nextPt[1]) < 0.5;
      if (sameX || sameY) {
        cleaned[cleaned.length - 1] = nextPt;
        continue;
      }
    }
    cleaned.push(nextPt);
  }
  return cleaned;
}


// 折れ線座標配列から矢印ヘッド付きの SVG commands 配列を生成
export function buildConnectorCommands(
  points: [number, number][],
  arrowSize = 11,
): any[][] {
  if (points.length < 2) {
    return [
      ["M", 0, 0],
      ["L", 10, 0],
    ];
  }

  const commands: any[][] = [["M", points[0][0], points[0][1]]];
  for (let i = 1; i < points.length; i++) {
    commands.push(["L", points[i][0], points[i][1]]);
  }

  // 最後の線分の向きに合わせて矢印ヘッドを追加
  const tip = points[points.length - 1];
  let prev = points[points.length - 2];
  for (let i = points.length - 2; i >= 0; i--) {
    if (Math.hypot(tip[0] - points[i][0], tip[1] - points[i][1]) > 0.5) {
      prev = points[i];
      break;
    }
  }

  const angle = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
  const spread = Math.PI / 6.5;
  const x1 = Number((tip[0] - arrowSize * Math.cos(angle - spread)).toFixed(2));
  const y1 = Number((tip[1] - arrowSize * Math.sin(angle - spread)).toFixed(2));
  const x2 = Number((tip[0] - arrowSize * Math.cos(angle + spread)).toFixed(2));
  const y2 = Number((tip[1] - arrowSize * Math.sin(angle + spread)).toFixed(2));

  commands.push(["M", x1, y1], ["L", tip[0], tip[1]], ["L", x2, y2]);
  return commands;
}

// path の commands から簡易バウンディングボックスを算出
export function computePathBox(commands: any[][]): BoxBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const cmd of commands) {
    for (let i = 1; i < cmd.length; i += 2) {
      const x = Number(cmd[i]);
      const y = Number(cmd[i + 1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
