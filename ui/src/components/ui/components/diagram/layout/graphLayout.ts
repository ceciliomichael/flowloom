import type {
  Bounds,
  DiagramData,
  DiagramGroupData,
  DiagramLayout,
  DiagramTextMetrics,
  Direction,
  PositionedGroup,
  PositionedNode,
  PositionedEdge,
} from "../types";
import { sizeNode } from "./textMetrics";
import { routeEdge } from "./edgeRouting";
import {
  labelSize,
  placeEdgeLabel,
  placeMultiplicity,
} from "./edgeLabelLayout";
import { smoothForwardEdge, straightUseCaseEdge } from "./edgeGeometry";
import {
  layoutUseCaseBoundary,
  layoutUseCaseColumns,
  placeUseCaseHeadings,
} from "./useCaseLayout";
import { normalizeUseCaseEdge } from "../parser/useCase";

interface Block {
  id: string;
  width: number;
  height: number;
  nodes: PositionedNode[];
  groups: PositionedGroup[];
}
const spacing = 112;
const crossGap = 76;
function shift(block: Block, x: number, y: number) {
  for (const item of [...block.nodes, ...block.groups]) {
    item.x += x;
    item.y += y;
  }
}
export function layoutGraph(
  data: DiagramData,
  metrics: DiagramTextMetrics,
): DiagramLayout {
  const nodeMap = new Map(data.nodes.map((node) => [node.id, node]));
  const groupMap = new Map(
    (data.groups ?? []).map((group) => [group.id, group]),
  );
  const direction = data.direction ?? "TB";
  function immediate(id: string, parent?: string): string | undefined {
    if (id === parent) return undefined;
    let current = id;
    let group = nodeMap.get(id)?.group ?? groupMap.get(id)?.group;
    while (group !== parent) {
      if (!group) return undefined;
      current = group;
      group = groupMap.get(current)?.group;
    }
    return current;
  }
  function build(
    group?: DiagramGroupData,
    inherited: Direction = direction,
  ): Block {
    const useCase = data.kind === "usecase";
    const nestedColumns =
      useCase &&
      group &&
      !data.nodes.some(
        (node) => node.group === group.id && node.type !== "actor",
      ) &&
      [...groupMap.values()].filter((child) => child.group === group.id)
        .length > 1;
    const dir =
      group?.direction ??
      (nestedColumns ? "LR" : useCase && group ? "TB" : inherited);
    const blocks: Block[] = data.nodes
      .filter(
        (node) =>
          node.group === group?.id &&
          !(data.kind === "usecase" && node.type === "actor"),
      )
      .map((node) => {
        const size = sizeNode(node, metrics);
        if (
          (node.type === "fork" || node.type === "join") &&
          (dir === "LR" || dir === "RL")
        )
          [size.width, size.height] = [size.height, size.width];
        return {
          id: node.id,
          ...size,
          nodes: [{ node, ...size, x: 0, y: 0 }],
          groups: [],
        };
      });
    for (const child of groupMap.values())
      if (child.group === group?.id) blocks.push(build(child, dir));
    if (data.kind === "usecase" && !group) {
      const actors = data.nodes
        .filter((node) => node.type === "actor")
        .map((node) => ({
          node,
          ...sizeNode(node, metrics),
          x: 0,
          y: 0,
        }));
      return layoutUseCaseColumns(blocks, actors, data.edges);
    }
    const ids = new Set(blocks.map((block) => block.id));
    const adjacent = new Map(
      blocks.map((block) => [block.id, new Set<string>()]),
    );
    for (const edge of data.edges) {
      const from = immediate(edge.from, group?.id),
        to = immediate(edge.to, group?.id);
      if (from && to && from !== to && ids.has(from) && ids.has(to))
        adjacent.get(from)!.add(to);
    }
    if (
      useCase &&
      group &&
      blocks.every((block) => block.nodes.length === 1 && !block.groups.length)
    ) {
      const complex =
        blocks.length >= 5 ||
        (!group.group &&
          blocks.length >= 3 &&
          [...adjacent.values()].some((targets) => targets.size > 1));
      if (complex) {
        return layoutUseCaseBoundary(
          group,
          blocks.flatMap((block) => block.nodes),
          data.edges,
          data.nodes,
          metrics,
        );
      }
    }
    // Remove DFS back-edges from ranking only; every original edge is rendered.
    const active = new Set<string>(),
      visited = new Set<string>(),
      order: string[] = [];
    const forward = new Map(blocks.map((block) => [block.id, [] as string[]]));
    function visit(id: string) {
      if (visited.has(id)) return;
      active.add(id);
      for (const to of adjacent.get(id) ?? []) {
        if (active.has(to)) continue;
        forward.get(id)!.push(to);
        visit(to);
      }
      active.delete(id);
      visited.add(id);
      order.push(id);
    }
    for (const block of blocks) visit(block.id);
    const rank = new Map(blocks.map((block) => [block.id, 0]));
    for (const id of order.reverse()) {
      for (const to of forward.get(id) ?? [])
        rank.set(to, Math.max(rank.get(to)!, rank.get(id)! + 1));
    }
    // Small boundaries can stay compact and vertical. Complex leaf boundaries
    // use the dedicated two-dimensional layout above.
    if (useCase && group) {
      const branches = [...adjacent.values()].some(
        (targets) => targets.size > 1,
      );
      if (nestedColumns || !group.group || !branches) {
        blocks.forEach((block, index) => rank.set(block.id, index));
      }
    }
    const layers: Block[][] = [];
    for (const block of blocks)
      (layers[rank.get(block.id)!] ??= []).push(block);
    // Barycentric ordering keeps sibling branches close to their predecessors.
    for (let i = 1; i < layers.length; i++) {
      const previous = layers[i - 1];
      const score = (block: Block) => {
        const parents = previous
          .map((candidate, index) =>
            forward.get(candidate.id)?.includes(block.id) ? index : -1,
          )
          .filter((index) => index >= 0);
        return parents.length
          ? parents.reduce((a, b) => a + b, 0) / parents.length
          : blocks.indexOf(block);
      };
      layers[i].sort((a, b) => score(a) - score(b));
    }
    const horizontal = dir === "LR" || dir === "RL";
    const labelExtents = data.edges
      .filter((edge) => {
        const from = immediate(edge.from, group?.id),
          to = immediate(edge.to, group?.id);
        return (
          edge.label &&
          from &&
          to &&
          from !== to &&
          ids.has(from) &&
          ids.has(to)
        );
      })
      .map((edge) => labelSize(edge.label!, metrics));
    const labelGap =
      Math.max(
        0,
        ...labelExtents.map((size) => (horizontal ? size.width : size.height)),
      ) + 48;
    const layerGap = Math.max(
      data.kind === "usecase" && group ? 64 : spacing,
      labelGap,
    );
    const main = (block: Block) => (horizontal ? block.width : block.height);
    const cross = (block: Block) => (horizontal ? block.height : block.width);
    const extents = layers.map(
      (layer) =>
        layer.reduce((sum, block) => sum + cross(block), 0) +
        Math.max(0, layer.length - 1) * crossGap,
    );
    const maxCross = Math.max(0, ...extents);
    const maxMain =
      layers.reduce((sum, layer) => sum + Math.max(0, ...layer.map(main)), 0) +
      Math.max(0, layers.length - 1) * layerGap;
    const contentWidth = horizontal ? maxMain : maxCross,
      contentHeight = horizontal ? maxCross : maxMain;
    const padding = group ? 34 : 0;
    const header = group ? metrics.lineHeight + 12 : 0;
    const width = Math.max(
      contentWidth + padding * 2,
      group ? metrics.width(group.label, 600) + padding * 2 : 0,
      group ? 110 : 1,
    );
    const height = Math.max(
      contentHeight + padding * 2 + header,
      group ? 72 : 1,
    );
    let mainOffset = 0;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const mainSize = Math.max(0, ...layer.map(main));
      let crossOffset = (maxCross - extents[i]) / 2;
      for (const block of layer) {
        let m = mainOffset + (mainSize - main(block)) / 2;
        if (dir === "BT" || dir === "RL") m = maxMain - m - main(block);
        const x = (horizontal ? m : crossOffset) + (width - contentWidth) / 2;
        const y =
          (horizontal ? (nestedColumns ? 0 : crossOffset) : m) +
          padding +
          header;
        shift(block, x, y);
        crossOffset += cross(block) + crossGap;
      }
      mainOffset += mainSize + layerGap;
    }
    const nodes = blocks.flatMap((block) => block.nodes);
    const groups = blocks.flatMap((block) => block.groups);
    if (group) groups.unshift({ group, x: 0, y: 0, width, height });
    return { id: group?.id ?? "$root", width, height, nodes, groups };
  }
  const block = build();
  const positions = new Map<string, Bounds>();
  for (const node of block.nodes) positions.set(node.node.id, node);
  for (const group of block.groups) positions.set(group.group.id, group);
  const labels: Bounds[] = [];
  const edges: PositionedEdge[] = [];
  let headers = block.groups.map((group) => ({
    x:
      data.kind === "usecase"
        ? group.x +
          (group.width - metrics.width(group.group.label, 600)) / 2 -
          8
        : group.x,
    y: group.y + (data.kind === "usecase" ? 5 : 0),
    width:
      data.kind === "usecase"
        ? metrics.width(group.group.label, 600) + 16
        : group.width,
    height: metrics.lineHeight + 12,
  }));
  for (const [index, originalEdge] of data.edges.entries()) {
    const edge =
      data.kind === "usecase"
        ? normalizeUseCaseEdge(
            originalEdge,
            nodeMap.get(originalEdge.from),
            nodeMap.get(originalEdge.to),
          )
        : originalEdge;
    const source = positions.get(edge.from)!,
      target = positions.get(edge.to)!;
    const contained = (node: PositionedNode, b: Bounds) =>
      node.x >= b.x &&
      node.y >= b.y &&
      node.x + node.width <= b.x + b.width &&
      node.y + node.height <= b.y + b.height;
    const obstacles: Bounds[] = block.nodes.filter(
      (node) =>
        node !== source &&
        node !== target &&
        !contained(node, source) &&
        !contained(node, target),
    );
    for (const [i, header] of headers.entries()) {
      if (block.groups[i] !== source && block.groups[i] !== target)
        obstacles.push(header);
    }
    const parent =
      nodeMap.get(edge.from)?.group ?? groupMap.get(edge.from)?.group;
    const targetParent =
      nodeMap.get(edge.to)?.group ?? groupMap.get(edge.to)?.group;
    const localDirection =
      parent && parent === targetParent
        ? (groupMap.get(parent)?.direction ??
          (data.kind === "usecase" ? "TB" : direction))
        : direction;
    let result: PositionedEdge;
    if (data.kind === "usecase") {
      result = straightUseCaseEdge(edge, source, target, obstacles, edges);
    } else {
      result = routeEdge(
        edge,
        source,
        target,
        obstacles,
        localDirection,
        edges,
        index,
      );
      if (data.kind === "flowchart" || !data.kind) {
        result = smoothForwardEdge(
          result,
          source,
          target,
          obstacles,
          localDirection,
          edges,
        );
      }
    }
    edges.push(result);
  }
  if (data.kind === "usecase") {
    headers = placeUseCaseHeadings(block.groups, edges, metrics);
  }
  for (const edge of edges) {
    edge.label = placeEdgeLabel(
      edge,
      [...block.nodes, ...headers],
      edges.filter((other) => other !== edge),
      labels,
      metrics,
      data.kind === "usecase",
    );
    if (edge.label) labels.push(edge.label);
  }
  for (const edge of edges) {
    edge.startLabel = placeMultiplicity(
      edge,
      false,
      [...block.nodes, ...headers],
      edges,
      labels,
      metrics,
    );
    if (edge.startLabel) labels.push(edge.startLabel);
    edge.endLabel = placeMultiplicity(
      edge,
      true,
      [...block.nodes, ...headers],
      edges,
      labels,
      metrics,
    );
    if (edge.endLabel) labels.push(edge.endLabel);
  }
  const bounds = [
    ...block.nodes,
    ...block.groups,
    ...labels,
    ...edges.flatMap((edge) =>
      [...edge.points, ...(edge.curve ?? [])].map((p) => ({
        ...p,
        width: 0,
        height: 0,
      })),
    ),
  ];
  const minX = Math.min(0, ...bounds.map((b) => b.x)) - 24,
    minY = Math.min(0, ...bounds.map((b) => b.y)) - 24;
  const maxX = Math.max(block.width, ...bounds.map((b) => b.x + b.width)) + 24,
    maxY = Math.max(block.height, ...bounds.map((b) => b.y + b.height)) + 24;
  shift(block, -minX, -minY);
  for (const edge of edges) {
    for (const point of [...edge.points, ...(edge.curve ?? [])]) {
      point.x -= minX;
      point.y -= minY;
    }
    for (const label of [edge.label, edge.startLabel, edge.endLabel])
      if (label) {
        label.x -= minX;
        label.y -= minY;
      }
  }
  return {
    nodes: block.nodes,
    groups: block.groups,
    edges,
    width: maxX - minX,
    height: maxY - minY,
  };
}
