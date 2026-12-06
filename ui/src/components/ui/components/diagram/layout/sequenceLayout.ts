import type {
  DiagramData,
  DiagramLayout,
  DiagramTextMetrics,
  PositionedEdge,
  PositionedNode,
} from "../types";
import { sizeNode, wrapText } from "./textMetrics";
export function layoutSequence(
  data: DiagramData,
  metrics: DiagramTextMetrics,
): DiagramLayout {
  const sizes = data.nodes.map((node) => sizeNode(node, metrics));
  const spacing = Math.max(
    64,
    ...data.edges.map((edge) =>
      Math.min(220, Math.max(0, metrics.width(edge.label ?? "") - 64)),
    ),
  );
  let x = 24;
  const header = Math.max(42, ...sizes.map((size) => size.height));
  const nodes: PositionedNode[] = data.nodes.map((node, i) => {
    const size = sizes[i];
    const positioned = { node, ...size, x, y: 24 + (header - size.height) / 2 };
    x += size.width + spacing;
    return positioned;
  });
  const map = new Map(nodes.map((node) => [node.node.id, node]));
  const center = (node: PositionedNode) => node.x + node.width / 2;
  let y = 24 + header + 42;
  const edges: PositionedEdge[] = data.edges.map((edge) => {
    const a = center(map.get(edge.from)!),
      b = center(map.get(edge.to)!);
    const lines = wrapText(edge.label ?? "", metrics, 220);
    const width = Math.max(
      24,
      ...lines.map((line) => metrics.width(line, 500) + 16),
    );
    const height = lines.length * metrics.lineHeight + 8;
    const self = a === b;
    const points = self
      ? [
          { x: a, y },
          { x: a + 54, y },
          { x: a + 54, y: y + 24 },
          { x: a, y: y + 24 },
        ]
      : [
          { x: a, y },
          { x: b, y },
        ];
    const label = edge.label
      ? {
          x: (self ? a + 27 : (a + b) / 2) - width / 2,
          y: y - height - 6,
          width,
          height,
        }
      : undefined;
    y += height + 28 + (self ? 24 : 0);
    return { edge, points, label };
  });
  const width = Math.max(
    100,
    ...nodes.map((node) => node.x + node.width + 24),
    ...edges.flatMap((edge) => edge.points.map((p) => p.x + 24)),
    ...edges.map(
      (edge) => (edge.label?.x ?? 0) + (edge.label?.width ?? 0) + 24,
    ),
  );
  return { nodes, edges, groups: [], width, height: y + 8 };
}
