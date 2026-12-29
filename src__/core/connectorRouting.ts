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

// 直線またはカギ線（直角折れ線）の経由点リストを生成
export function computeConnectorPoints(
  start: ConnectorEndpoint,
  end: ConnectorEndpoint,
  style: ConnectorStyle,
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

  // カギ線（直角折れ線）オートルーティング（図形内側への侵入を回避）
  const margin = 24;
  const [sdx, sdy] = sideDir(start.port);
  const [edx, edy] = sideDir(end.port);

  const p1: [number, number] = [sx + sdx * margin, sy + sdy * margin];
  const p2: [number, number] = [ex + edx * margin, ey + edy * margin];

  const startHorizontal = start.port === "left" || start.port === "right";
  const endHorizontal = end.port === "left" || end.port === "right";

  const pts: [number, number][] = [[sx, sy], p1];

  if (startHorizontal && endHorizontal) {
    if (start.port === "left" && end.port === "left") {
      // 両方左向き：より左側の外周を回る
      const routeX = Math.min(p1[0], p2[0]);
      pts.push([routeX, p1[1]], [routeX, p2[1]]);
    } else if (start.port === "right" && end.port === "right") {
      // 両方右向き：より右側の外周を回る
      const routeX = Math.max(p1[0], p2[0]);
      pts.push([routeX, p1[1]], [routeX, p2[1]]);
    } else {
      // right -> left または left -> right
      const forward =
        (start.port === "right" && p1[0] <= p2[0]) ||
        (start.port === "left" && p1[0] >= p2[0]);
      if (forward) {
        const midX = (p1[0] + p2[0]) / 2;
        pts.push([midX, p1[1]], [midX, p2[1]]);
      } else {
        // 逆行する場合は上下に迂回して図形本体を避ける
        const detourY =
          sy <= ey
            ? Math.max(sy, ey) + margin * 2.5
            : Math.min(sy, ey) - margin * 2.5;
        pts.push([p1[0], detourY], [p2[0], detourY]);
      }
    }
  } else if (!startHorizontal && !endHorizontal) {
    if (start.port === "top" && end.port === "top") {
      // 両方上向き：より上側の外周を回る（画像ケースの解決）
      const routeY = Math.min(p1[1], p2[1]);
      pts.push([p1[0], routeY], [p2[0], routeY]);
    } else if (start.port === "bottom" && end.port === "bottom") {
      // 両方下向き：より下側の外周を回る
      const routeY = Math.max(p1[1], p2[1]);
      pts.push([p1[0], routeY], [p2[0], routeY]);
    } else {
      // bottom -> top または top -> bottom
      const forward =
        (start.port === "bottom" && p1[1] <= p2[1]) ||
        (start.port === "top" && p1[1] >= p2[1]);
      if (forward) {
        const midY = (p1[1] + p2[1]) / 2;
        pts.push([p1[0], midY], [p2[0], midY]);
      } else {
        // 逆行する場合は左右に迂回して図形本体を避ける
        const detourX =
          sx <= ex
            ? Math.max(sx, ex) + margin * 3
            : Math.min(sx, ex) - margin * 3;
        pts.push([detourX, p1[1]], [detourX, p2[1]]);
      }
    }
  } else if (startHorizontal && !endHorizontal) {
    // 水平ポート → 垂直ポート
    const towardsEndY =
      (end.port === "top" && p1[1] <= p2[1]) ||
      (end.port === "bottom" && p1[1] >= p2[1]);
    const towardsEndX =
      (start.port === "right" && p1[0] <= p2[0]) ||
      (start.port === "left" && p1[0] >= p2[0]);

    if (towardsEndX && towardsEndY) {
      pts.push([p2[0], p1[1]]);
    } else {
      const midY = (p1[1] + p2[1]) / 2;
      pts.push([p1[0], midY], [p2[0], midY]);
    }
  } else {
    // 垂直ポート → 水平ポート
    const towardsEndX =
      (end.port === "left" && p1[0] <= p2[0]) ||
      (end.port === "right" && p1[0] >= p2[0]);
    const towardsEndY =
      (start.port === "bottom" && p1[1] <= p2[1]) ||
      (start.port === "top" && p1[1] >= p2[1]);

    if (towardsEndX && towardsEndY) {
      pts.push([p1[0], p2[1]]);
    } else {
      const midX = (p1[0] + p2[0]) / 2;
      pts.push([midX, p1[1]], [midX, p2[1]]);
    }
  }

  pts.push(p2, [ex, ey]);

  // 連続する重複点・同一直線上の冗長な中間点を整理
  const cleaned: [number, number][] = [];
  for (const pt of pts) {
    const prev = cleaned.at(-1);
    if (
      prev &&
      Math.abs(prev[0] - pt[0]) < 0.5 &&
      Math.abs(prev[1] - pt[1]) < 0.5
    ) {
      continue;
    }
    cleaned.push([Number(pt[0].toFixed(2)), Number(pt[1].toFixed(2))]);
  }
  return cleaned;
}

// 直線またはカギ線（直角折れ線）の経由点リストを生成
export function computeConnectorPoints__(
  start: ConnectorEndpoint,
  end: ConnectorEndpoint,
  style: ConnectorStyle,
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

  // カギ線（直角折れ線）オートルーティング
  const margin = 24;
  const [sdx, sdy] = sideDir(start.port);
  const [edx, edy] = sideDir(end.port);

  const p1: [number, number] = [sx + sdx * margin, sy + sdy * margin];
  const p2: [number, number] = [ex + edx * margin, ey + edy * margin];

  const startHorizontal = start.port === "left" || start.port === "right";
  const endHorizontal = end.port === "left" || end.port === "right";

  const pts: [number, number][] = [[sx, sy], p1];

  if (startHorizontal && endHorizontal) {
    const midX = (p1[0] + p2[0]) / 2;
    pts.push([midX, p1[1]], [midX, p2[1]]);
  } else if (!startHorizontal && !endHorizontal) {
    const midY = (p1[1] + p2[1]) / 2;
    pts.push([p1[0], midY], [p2[0], midY]);
  } else if (startHorizontal && !endHorizontal) {
    pts.push([p2[0], p1[1]]);
  } else {
    pts.push([p1[0], p2[1]]);
  }

  pts.push(p2, [ex, ey]);

  // 連続する重複点・同一直線上の冗長な中間点を整理
  const cleaned: [number, number][] = [];
  for (const pt of pts) {
    const prev = cleaned.at(-1);
    if (
      prev &&
      Math.abs(prev[0] - pt[0]) < 0.5 &&
      Math.abs(prev[1] - pt[1]) < 0.5
    ) {
      continue;
    }
    cleaned.push([Number(pt[0].toFixed(2)), Number(pt[1].toFixed(2))]);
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
