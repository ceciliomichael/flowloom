import type { DiagramData } from "../types";
import { sourceLines, directionOf, validateData } from "./validation";
import { parseFlowchart } from "./flowchart";
import { parseClassDiagram } from "./classDiagram";
import { parseStateDiagram } from "./stateDiagram";
import { parseUseCase } from "./useCase";
import { parseSequence } from "./sequence";
import { parseEntityRelationship } from "./entityRelationship";
import { parseMindmap } from "./mindmap";
import { parseGantt } from "./gantt";
import { parseChart } from "./charts";

export function parseDiagram(source: string): DiagramData {
  const lines = sourceLines(source);
  const header = lines.shift()?.text;
  if (!header) throw new Error("Enter a diagram definition.");
  const flow = /^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)$/.exec(header);
  let data: DiagramData;
  if (flow) data = parseFlowchart(lines, directionOf(flow[1]));
  else if (header === "classDiagram") data = parseClassDiagram(lines);
  else if (header === "stateDiagram-v2" || header === "stateDiagram")
    data = parseStateDiagram(lines);
  else if (header === "usecase" || header === "usecase-beta")
    data = parseUseCase(lines);
  else if (header === "sequenceDiagram") data = parseSequence(lines);
  else if (header === "erDiagram") data = parseEntityRelationship(lines);
  else if (header === "mindmap") data = parseMindmap(lines);
  else if (header === "gantt") data = parseGantt(lines);
  else if (/^pie(?: showData)?$/.test(header)) data = parseChart(lines, "pie");
  else if (header === "xychart-beta" || header === "xychart")
    data = parseChart(lines, "xy");
  else throw new Error("Unsupported diagram type: " + header);
  if (!data.nodes.length && !data.tasks?.length && !data.chart)
    throw new Error("Diagram is empty.");
  return validateData(data);
}
