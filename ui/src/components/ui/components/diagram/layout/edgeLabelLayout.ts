import type {
  Bounds,
  DiagramTextMetrics,
  PositionedEdge,
} from "../types";
import { wrapText } from "./textMetrics";
import { edgePolyline, segmentHits } from "./edgeGeometry";
export { segmentHits } from "./edgeGeometry";

export function overlaps(a: Bounds, b: Bounds, padding = 0) {
  return (
    a.x < b.x + b.width + padding &&
    a.x + a.width + padding > b.x &&
    a.y < b.y + b.height + padding &&
    a.y + a.height + padding > b.y
  );
}
export function labelSize(text: string, metrics: DiagramTextMetrics) {
  const lines = wrapText(text, metrics, 180, 500);
  return {
    width: Math.max(28, ...lines.map((line) => metrics.width(line, 500) + 16)),
    height: lines.length * metrics.lineHeight + 8,
  };
}

export function placeMultiplicity(
  edge: PositionedEdge,
  end: boolean,
  obstacles: readonly Bounds[],
  edges: readonly PositionedEdge[],
  labels: readonly Bounds[],
  metrics: DiagramTextMetrics,
): Bounds | undefined {
  const value = end ? edge.edge.endLabel : edge.edge.startLabel;
  if (!value) return undefined;
  const width = Math.max(24, metrics.width(value, 500) + 12);
  const height = metrics.lineHeight + 4;
  const points = end ? [...edgePolyline(edge)].reverse() : edgePolyline(edge);
  const paths = edges.map(edgePolyline);
  let best: Bounds | undefined,
    score = Infinity,
    traversed = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) continue;
    const dx = (b.x - a.x) / length,
      dy = (b.y - a.y) / length;
    for (const fraction of [0.25, 0.5, 0.75]) {
      const distance = traversed + fraction * length;
      if (distance < 18) continue;
      for (const side of [-1, 1]) {
        const offset =
          (Math.abs(dy) * width) / 2 + (Math.abs(dx) * height) / 2 + 8;
        const x = a.x + dx * fraction * length - dy * offset * side - width / 2;
        const y =
          a.y + dy * fraction * length + dx * offset * side - height / 2;
        const box = { x, y, width, height };
        const collisions =
          obstacles.filter((item) => overlaps(box, item, 5)).length +
          labels.filter((item) => overlaps(box, item, 4)).length;
        let crossings = 0;
        for (const path of paths)
          for (let j = 1; j < path.length; j++)
            if (segmentHits(path[j - 1], path[j], box, 4)) crossings++;
        const cost =
          collisions * 100000 + crossings * 10000 + Math.abs(distance - 32);
        if (cost < score) {
          score = cost;
          best = box;
        }
      }
    }
    traversed += length;
  }
  return best;
}

// Position after every connector has been routed, so labels can avoid future
// as well as preceding edges. Prefer the middle of a straight, clear segment.
export function placeEdgeLabel(
  edge: PositionedEdge,
  obstacles: readonly Bounds[],
  others: readonly PositionedEdge[],
  labels: readonly Bounds[],
  metrics: DiagramTextMetrics,
  beside = false,
): Bounds | undefined {
  if (!edge.edge.label) return undefined;
  const { width, height } = labelSize(edge.edge.label, metrics);
  const points = edgePolyline(edge);
  const otherPaths = others.map(edgePolyline);
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  const total = lengths.reduce((a, b) => a + b, 0);
  let best: Bounds | undefined;
  let score = Infinity;
  let traversed = 0;
  for (let i = 0; i < lengths.length; i++) {
    const a = points[i],
      b = points[i + 1],
      length = lengths[i];
    if (!length) continue;
    const halfExtent =
      (Math.abs(b.x - a.x) * width + Math.abs(b.y - a.y) * height) /
      (2 * length);
    const fractions = beside
      ? Array.from({ length: 19 }, (_, index) => (index + 1) / 20)
      : [0.5, 0.35, 0.65, 0.2, 0.8];
    for (const fraction of fractions) {
      const p = {
        x: a.x + (b.x - a.x) * fraction,
        y: a.y + (b.y - a.y) * fraction,
      };
      const candidate = {
        x: p.x - width / 2,
        y: p.y - height / 2,
        width,
        height,
      };
      const dx = (b.x - a.x) / length;
      const dy = (b.y - a.y) / length;
      const separation = (Math.abs(dy) * width + Math.abs(dx) * height) / 2 + 4;
      const candidates = beside
        ? [0, 4, 8, 16, 24, 32, 48, 64].flatMap((extra) =>
            [-1, 1].map((side) => ({
              ...candidate,
              x: candidate.x - dy * (separation + extra) * side,
              y: candidate.y + dx * (separation + extra) * side,
              extra,
            })),
          )
        : [{ ...candidate, extra: 0 }];
      for (const candidate of candidates) {
        const position = traversed + length * fraction;
        const clear = edge.curve
          ? Math.min(position, total - position) - Math.hypot(width, height) / 2
          : Math.min(length * fraction, length * (1 - fraction)) - halfExtent;
        const collisions =
          obstacles.filter((r) => overlaps(candidate, r, 10)).length +
          labels.filter((r) => overlaps(candidate, r, 8)).length;
        let crossings = 0;
        let actualCrossings = 0;
        for (const other of otherPaths) {
          for (let j = 1; j < other.length; j++) {
            if (segmentHits(other[j - 1], other[j], candidate, 7)) crossings++;
            if (beside && segmentHits(other[j - 1], other[j], candidate, 1))
              actualCrossings++;
          }
        }
        const cornerPenalty = Math.max(0, 14 - clear) * 30;
        const value =
          (beside
            ? (obstacles.filter((r) => overlaps(candidate, r, 1)).length +
                labels.filter((r) => overlaps(candidate, r, 4)).length) *
                1_000_000 +
              actualCrossings * 1_000_000
            : 0) +
          collisions * 100000 +
          crossings * 10000 +
          cornerPenalty +
          candidate.extra * 3 +
          Math.abs(traversed + length * fraction - total / 2);
        if (value < score) {
          score = value;
          best = candidate;
        }
      }
    }
    traversed += length;
  }
  return best;
}
