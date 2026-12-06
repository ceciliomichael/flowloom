import type { DiagramTextMetrics } from "../types";

export function createTextMetrics(
  fontFamily = "system-ui, sans-serif",
  fontSize = 13,
  useCanvas = true,
): DiagramTextMetrics {
  let context: CanvasRenderingContext2D | null = null;
  if (
    useCanvas &&
    typeof document !== "undefined" &&
    typeof CanvasRenderingContext2D !== "undefined"
  ) {
    context = document.createElement("canvas").getContext("2d");
  }
  const cache = new Map<string, { width: number; baseline: number }>();
  function measure(text: string, weight = 400) {
    const key = weight + ":" + text;
    const previous = cache.get(key);
    if (previous) return previous;
    let width = Array.from(text).length * fontSize * 0.65;
    let baseline = fontSize * 0.3;
    if (context) {
      context.font = weight + " " + fontSize + "px " + fontFamily;
      const measured = context.measureText(text);
      width = Math.max(
        measured.width,
        measured.actualBoundingBoxLeft + measured.actualBoundingBoxRight,
      );
      const ink =
        measured.actualBoundingBoxAscent - measured.actualBoundingBoxDescent;
      if (Number.isFinite(ink)) baseline = ink / 2;
    }
    const result = { width, baseline };
    cache.set(key, result);
    return result;
  }
  return {
    width: (text, weight) => measure(text, weight).width,
    baseline: (text, weight) => measure(text, weight).baseline,
    fontSize,
    lineHeight: Math.ceil(fontSize * 1.5),
  };
}

export function wrapText(
  text: string,
  metrics: DiagramTextMetrics,
  width = 240,
  weight = 400,
): string[] {
  const result: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && metrics.width(next, weight) > width) {
        result.push(line);
        line = "";
      }
      if (metrics.width(word, weight) > width) {
        if (line) {
          result.push(line);
          line = "";
        }
        for (const character of word) {
          if (line && metrics.width(line + character, weight) > width) {
            result.push(line);
            line = "";
          }
          line += character;
        }
      } else line = line ? line + " " + word : word;
    }
    result.push(line);
  }
  return result;
}

export function nodeTextLines(
  node: import("../types").DiagramNodeData,
  metrics: DiagramTextMetrics,
) {
  return {
    title: wrapText(node.label, metrics, 240, 600),
    stereotype: node.stereotype
      ? wrapText("<<" + node.stereotype + ">>", metrics)
      : [],
    attributes: (node.attributes ?? []).flatMap((value) =>
      wrapText(value, metrics, 300),
    ),
    methods: (node.methods ?? []).flatMap((value) =>
      wrapText(value, metrics, 300),
    ),
  };
}
export function sizeNode(
  node: import("../types").DiagramNodeData,
  metrics: DiagramTextMetrics,
) {
  const lines = nodeTextLines(node, metrics);
  const labelWidth = Math.max(
    0,
    ...lines.title.map((line) => metrics.width(line, 600)),
  );
  const labelHeight = lines.title.length * metrics.lineHeight;
  const width = Math.max(108, Math.ceil(labelWidth + 32));
  const height = Math.max(42, labelHeight + 20);
  switch (node.type) {
    case "class":
    case "entity": {
      const rows = [...lines.stereotype, ...lines.attributes, ...lines.methods];
      const sectionWidth = Math.max(
        0,
        ...rows.map((line) => metrics.width(line)),
      );
      return {
        width: Math.max(140, width, Math.ceil(sectionWidth + 32)),
        height:
          (lines.title.length + rows.length) * metrics.lineHeight +
          16 +
          (lines.attributes.length ? 16 : 0) +
          (lines.methods.length ? 16 : 0),
      };
    }
    case "decision":
      return {
        width: Math.max(138, (labelWidth + 24) * 1.8),
        height: Math.max(80, (labelHeight + 16) * 1.8),
      };
    case "usecase":
      return {
        width: Math.max(138, (labelWidth + 24) * 1.25),
        height: Math.max(50, (labelHeight + 12) * 1.4),
      };
    case "circle": {
      const size = Math.max(52, Math.hypot(labelWidth + 20, labelHeight + 20));
      return { width: size, height: size };
    }
    case "database":
      return { width: Math.max(118, width), height: height + 24 };
    case "actor":
      return { width: Math.max(82, labelWidth + 20), height: 62 + labelHeight };
    case "input":
    case "asymmetric":
    case "subprocess":
      return { width: width + 24, height };
    case "fork":
    case "join":
      return { width: 82, height: 10 };
    case "start":
      return { width: 18, height: 18 };
    case "end":
      return { width: 24, height: 24 };
    default:
      return { width, height };
  }
}
