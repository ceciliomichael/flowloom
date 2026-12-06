import type { DiagramData, DiagramChartData } from "../types";
import { cleanLabel, syntaxError, type SourceLine } from "./validation";

export function parseChart(
  lines: SourceLine[],
  kind: "pie" | "xy",
): DiagramData {
  let title: string | undefined;
  let labels: string[] = [];
  const values: number[] = [];
  const series: DiagramChartData["series"][number][] = [];
  let min: number | undefined;
  let max: number | undefined;
  let yAxisTitle: string | undefined;
  for (const { text, number } of lines) {
    let match: RegExpExecArray | null;
    if ((match = /^title\s+(.+)$/.exec(text))) title = cleanLabel(match[1]);
    else if (
      kind === "pie" &&
      (match = /^"([^"]+)"\s*:\s*(\d+(?:\.\d+)?)$/.exec(text))
    ) {
      labels.push(match[1]);
      values.push(Number(match[2]));
    } else if (kind === "xy" && (match = /^x-axis\s+\[(.+)\]$/.exec(text))) {
      labels = match[1].split(",").map(cleanLabel);
    } else if (
      kind === "xy" &&
      (match =
        /^y-axis(?:\s+"([^"]+)")?\s+(-?\d+(?:\.\d+)?)\s*-->\s*(-?\d+(?:\.\d+)?)$/.exec(
          text,
        ))
    ) {
      yAxisTitle = match[1];
      min = Number(match[2]);
      max = Number(match[3]);
      if (max <= min) syntaxError(number, "Invalid axis range.");
    } else if (
      kind === "xy" &&
      (match = /^(bar|line)\s+\[(.+)\]$/.exec(text))
    ) {
      const data = match[2].split(",").map((part) => {
        if (!/^-?\d+(?:\.\d+)?$/.test(part.trim()))
          syntaxError(number, "Expected numeric chart values.");
        return Number(part);
      });
      series.push({
        name: match[1] + " " + (series.length + 1),
        type: match[1] === "bar" ? "bar" : "line",
        values: data,
      });
    } else syntaxError(number, "Unsupported chart statement: " + text);
  }
  if (kind === "pie") {
    if (values.reduce((a, b) => a + b, 0) <= 0)
      throw new Error("Pie chart requires positive total.");
    series.push({ name: "Values", type: "pie", values });
  }
  if (!labels.length || !series.length)
    throw new Error("Chart requires labels and values.");
  return {
    kind,
    title,
    nodes: [],
    edges: [],
    chart: { labels, series, min, max, yAxisTitle },
  };
}
