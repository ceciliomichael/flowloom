import type {
  Bounds,
  DiagramEdgeData,
  DiagramGroupData,
  DiagramNodeData,
  DiagramTextMetrics,
  Point,
  PositionedEdge,
  PositionedGroup,
  PositionedNode,
} from "../types";
import { segmentHits } from "./edgeGeometry";

// Arrange a complex leaf boundary as a compact two-dimensional graph.
// Score a bounded set of layouts rather than treating dependencies as a flow.
export function layoutUseCaseBoundary(
  group: DiagramGroupData,
  nodes: PositionedNode[],
  edges: readonly DiagramEdgeData[],
  allNodes: readonly DiagramNodeData[],
  metrics: DiagramTextMetrics,
): Block {
  const count = nodes.length;
  const indices = new Map(nodes.map((node, index) => [node.node.id, index]));
  const links = edges.flatMap((edge) => {
    const from = indices.get(edge.from);
    const to = indices.get(edge.to);
    return from !== undefined && to !== undefined && from !== to
      ? [{ from, to }]
      : [];
  });
  const actorSide = new Map(
    allNodes
      .filter((node) => node.type === "actor")
      .map((node) => [node.id, node.actorKind === "system" ? 1 : -1]),
  );
  const preferences = Array.from({ length: count }, () => 0);
  for (const edge of edges) {
    const from = indices.get(edge.from);
    const to = indices.get(edge.to);
    if (from !== undefined) preferences[from] += actorSide.get(edge.to) ?? 0;
    if (to !== undefined) preferences[to] += actorSide.get(edge.from) ?? 0;
  }
  const width = Math.max(...nodes.map((node) => node.width));
  const height = Math.max(...nodes.map((node) => node.height));
  const gapX = 132;
  const gapY = Math.max(80, metrics.lineHeight * 3 + 20);
  const cellWidth = width + gapX;
  const cellHeight = height + gapY;
  const padding = 34;
  const header = metrics.lineHeight + 12;
  const cross = (a: Point, b: Point, c: Point) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  let bestScore = Infinity;
  let bestPositions: Point[] = [];
  let bestWidth = 0;
  let bestHeight = 0;
  const columns = [
    ...new Set([
      2,
      3,
      Math.max(2, Math.round(Math.sqrt((count * cellHeight) / cellWidth))),
      Math.ceil(Math.sqrt(count)),
    ]),
  ].filter(
    (value) =>
      value <= count && value <= Math.max(3, Math.ceil(Math.sqrt(count))),
  );
  const degree = nodes.map(
    (_, index) =>
      links.filter((link) => link.from === index || link.to === index).length,
  );
  const byDegree = nodes
    .map((_, index) => index)
    .sort((a, b) => degree[b] - degree[a] || a - b);
  for (const cols of columns) {
    const rows = Math.ceil(count / cols);
    const stagger = cols < count && rows > 1 ? Math.min(64, gapX / 2) : 0;
    const contentWidth = cols * cellWidth - gapX + stagger;
    const contentHeight = rows * cellHeight - gapY;
    const boundsWidth = Math.max(
      contentWidth + padding * 2,
      metrics.width(group.label, 600) + padding * 2,
    );
    const boundsHeight = contentHeight + padding * 2 + header;
    const slots = Array.from({ length: count }, (_, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      return {
        x:
          (boundsWidth - contentWidth) / 2 +
          width / 2 +
          col * cellWidth +
          (row % 2) * stagger,
        y: padding + header + height / 2 + row * cellHeight,
      };
    });
    function score(order: number[]) {
      const positions: Point[] = [];
      order.forEach((node, slot) => {
        positions[node] = slots[slot];
      });
      const boxes = nodes.map((node, index) => ({
        x: positions[index].x - node.width / 2,
        y: positions[index].y - node.height / 2,
        width: node.width,
        height: node.height,
      }));
      let cost =
        (boundsWidth * boundsHeight) / 4000 +
        Math.abs(boundsWidth / boundsHeight - 1.15) * 40;
      for (const [index, point] of positions.entries()) {
        cost += preferences[index] * (boundsWidth / 2 - point.x) * 0.12;
      }
      for (const [index, link] of links.entries()) {
        const a = positions[link.from],
          b = positions[link.to];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        cost += length * 0.18;
        for (const [other, box] of boxes.entries()) {
          if (
            other !== link.from &&
            other !== link.to &&
            segmentHits(a, b, box, 12)
          )
            cost += 12000;
        }
        for (let j = 0; j < index; j++) {
          const other = links[j];
          const c = positions[other.from],
            d = positions[other.to];
          if (
            cross(a, b, c) * cross(a, b, d) < 0 &&
            cross(c, d, a) * cross(c, d, b) < 0
          )
            cost += 1800;
          const otherLength = Math.hypot(d.x - c.x, d.y - c.y);
          if (!length || !otherLength) continue;
          const parallel =
            Math.abs((b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)) /
            (length * otherLength);
          if (parallel < 0.06 && Math.abs(cross(a, b, c)) / length < 18) {
            const t1 =
              ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / length;
            const t2 =
              ((d.x - a.x) * (b.x - a.x) + (d.y - a.y) * (b.y - a.y)) / length;
            cost +=
              Math.max(
                0,
                Math.min(length, Math.max(t1, t2)) -
                  Math.max(0, Math.min(t1, t2)),
              ) * 12;
          }
        }
      }
      return { cost, positions };
    }
    const natural = nodes.map((_, index) => index);
    // For large boundaries keep the search bounded; all candidates remain deterministic.
    const budget = count <= 12 ? 240 : count <= 30 ? 80 : 16;
    for (const seed of [natural, byDegree]) {
      const order = [...seed];
      let current = score(order);
      let checked = 0;
      let improved = true;
      while (improved && checked < budget) {
        improved = false;
        for (let i = 0; i < count - 1 && checked < budget; i++) {
          for (let j = i + 1; j < count && checked < budget; j++) {
            [order[i], order[j]] = [order[j], order[i]];
            const next = score(order);
            checked++;
            if (next.cost < current.cost - 0.01) {
              current = next;
              improved = true;
            } else {
              [order[i], order[j]] = [order[j], order[i]];
            }
          }
        }
      }
      if (current.cost < bestScore) {
        bestScore = current.cost;
        bestPositions = current.positions;
        bestWidth = boundsWidth;
        bestHeight = boundsHeight;
      }
    }
  }
  nodes.forEach((node, index) => {
    node.x = bestPositions[index].x - node.width / 2;
    node.y = bestPositions[index].y - node.height / 2;
  });
  return {
    id: group.id,
    width: bestWidth,
    height: bestHeight,
    nodes,
    groups: [{ group, x: 0, y: 0, width: bestWidth, height: bestHeight }],
  };
}

interface Block {
  id: string;
  width: number;
  height: number;
  nodes: PositionedNode[];
  groups: PositionedGroup[];
}

const actorGap = 48;
const boundaryGap = 112;

// Keep actors independent of edge direction. Place each column near the
// use cases it serves, then separate overlapping actor bounds.
export function layoutUseCaseColumns(
  blocks: Block[],
  actors: PositionedNode[],
  edges: readonly DiagramEdgeData[],
): Block {
  const human = actors.filter((actor) => actor.node.actorKind !== "system");
  const system = actors.filter((actor) => actor.node.actorKind === "system");
  const leftWidth = Math.max(0, ...human.map((actor) => actor.width));
  const rightWidth = Math.max(0, ...system.map((actor) => actor.width));
  const centerWidth = Math.max(1, ...blocks.map((block) => block.width));
  const centerX = leftWidth + (human.length ? boundaryGap : 0);
  let y = 0;
  for (const block of blocks) {
    const x = centerX + (centerWidth - block.width) / 2;
    for (const item of [...block.nodes, ...block.groups]) {
      item.x += x;
      item.y += y;
    }

    y += block.height + actorGap;
  }
  const contentHeight = Math.max(1, y - actorGap);
  const nodes = blocks.flatMap((block) => block.nodes);
  const groups = blocks.flatMap((block) => block.groups);
  const positions = new Map<string, PositionedNode | PositionedGroup>([
    ...nodes.map((node) => [node.node.id, node] as const),
    ...groups.map((group) => [group.group.id, group] as const),
  ]);
  function placeColumn(column: PositionedNode[], x: number, width: number) {
    const desired = column.map((actor) => {
      const connected = edges.flatMap((edge) => {
        const id =
          edge.from === actor.node.id
            ? edge.to
            : edge.to === actor.node.id
              ? edge.from
              : undefined;
        const target = id ? positions.get(id) : undefined;
        return target ? [target.y + target.height / 2] : [];
      });
      const center = connected.length
        ? connected.reduce((sum, value) => sum + value, 0) / connected.length
        : contentHeight / 2;
      return { actor, y: center - 32 };
    });
    desired.sort((a, b) => a.y - b.y);
    let bottom = -actorGap;
    for (const { actor, y: preferred } of desired) {
      actor.x = x + (width - actor.width) / 2;
      actor.y = Math.max(preferred, bottom + actorGap);
      bottom = actor.y + actor.height;
    }
  }
  const rightX = centerX + centerWidth + (system.length ? boundaryGap : 0);
  placeColumn(human, 0, leftWidth);
  placeColumn(system, rightX, rightWidth);
  nodes.push(...actors);
  const minY = Math.min(0, ...nodes.map((node) => node.y));
  const height =
    Math.max(contentHeight, ...nodes.map((node) => node.y + node.height)) -
    minY;
  if (minY < 0) for (const item of [...nodes, ...groups]) item.y -= minY;
  return { id: "$root", nodes, groups, width: rightX + rightWidth, height };
}

// Titles occupy real space in the boundary header, not a connector mask.
// Prefer the centered position, then search the available header width.
export function placeUseCaseHeadings(
  groups: PositionedGroup[],
  edges: readonly PositionedEdge[],
  metrics: DiagramTextMetrics,
): Bounds[] {
  return groups.map((group) => {
    const width = metrics.width(group.group.label, 600) + 16;
    const height = metrics.lineHeight + 10;
    const center = group.width / 2;
    const limit = Math.max(0, (group.width - width) / 2 - 8);
    let best = center;
    let bestScore = Infinity;
    const candidates = [center];
    for (let offset = 8; offset < limit; offset += 8) {
      candidates.push(center - offset, center + offset);
    }
    candidates.push(center - limit, center + limit);
    for (const x of candidates) {
      const box = { x: group.x + x - width / 2, y: group.y + 5, width, height };
      const crossings = edges.filter((edge) =>
        segmentHits(edge.points[0], edge.points.at(-1)!, box, 4),
      ).length;
      const score = crossings * 10000 + Math.abs(x - center);
      if (score < bestScore) {
        best = x;
        bestScore = score;
      }
      if (!crossings && x === center) break;
    }
    group.labelX = best;
    return { x: group.x + best - width / 2, y: group.y + 5, width, height };
  });
}
