import type { DiagramData, DiagramTask } from "../types";
import { syntaxError, type SourceLine } from "./validation";
const day = 86400000;
function date(value: string, line: number) {
  const result = Date.parse(value + "T00:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(result) ||
    new Date(result).toISOString().slice(0, 10) !== value
  )
    syntaxError(line, "Expected an ISO date (YYYY-MM-DD).");
  return result;
}
export function parseGantt(lines: SourceLine[]): DiagramData {
  const tasks: DiagramTask[] = [];
  let title: string | undefined;
  let section: string | undefined;
  for (const { text, number } of lines) {
    if (text.startsWith("title ")) {
      title = text.slice(6);
      continue;
    }
    if (text.startsWith("section ")) {
      section = text.slice(8);
      continue;
    }
    if (text === "dateFormat YYYY-MM-DD") continue;
    const match = /^([^:]+):\s*(.+)$/.exec(text);
    if (!match) syntaxError(number, "Expected a dated task.");
    const parts = match[2].split(",").map((part) => part.trim());
    let status: DiagramTask["status"];
    if (["done", "active", "crit", "milestone"].includes(parts[0]))
      status = parts.shift() as DiagramTask["status"];
    const id = parts.length === 3 ? parts.shift()! : "task" + tasks.length;
    if (parts.length !== 2 || tasks.some((task) => task.id === id))
      syntaxError(number, "Expected unique task ID, start and end/duration.");
    const after = /^after\s+([\w-]+)$/.exec(parts[0])?.[1];
    const previous = tasks.find((task) => task.id === after);
    if (after && !previous)
      syntaxError(number, "Unknown preceding task: " + after);
    const start = previous ? previous.end : date(parts[0], number);
    const duration = /^(\d+)d$/.exec(parts[1]);
    const end = duration
      ? start + Number(duration[1]) * day
      : date(parts[1], number);
    tasks.push({
      id,
      label: match[1].trim(),
      section,
      start,
      end,
      status,
      after,
    });
  }
  return { kind: "gantt", title, nodes: [], edges: [], tasks };
}
