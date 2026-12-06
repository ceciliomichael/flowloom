import type { CSSProperties } from "react";

export type Direction = "TB" | "BT" | "LR" | "RL";
export type DiagramKind =
  | "flowchart"
  | "class"
  | "state"
  | "usecase"
  | "sequence"
  | "er"
  | "mindmap"
  | "gantt"
  | "pie"
  | "xy";
export type NodeType =
  | "process"
  | "decision"
  | "terminal"
  | "database"
  | "circle"
  | "input"
  | "subprocess"
  | "asymmetric"
  | "usecase"
  | "actor"
  | "class"
  | "entity"
  | "state"
  | "fork"
  | "join"
  | "start"
  | "end";
export type Marker =
  | "arrow"
  | "open"
  | "triangle"
  | "diamond"
  | "filled-diamond"
  | "crow"
  | "one"
  | "optional"
  | "many"
  | "zero-many"
  | "zero-one"
  | "one-many";
export interface DiagramStyle {
  fill?: string;
  stroke?: string;
  color?: string;
  strokeWidth?: number;
  dash?: string;
}
export interface DiagramNodeData {
  id: string;
  type: NodeType;
  label: string;
  actorKind?: "human" | "system";
  group?: string;
  stereotype?: string;
  attributes?: readonly string[];
  methods?: readonly string[];
  style?: DiagramStyle;
}
export interface DiagramEdgeData {
  from: string;
  to: string;
  label?: string;
  startLabel?: string;
  endLabel?: string;
  start?: Marker;
  end?: Marker;
  dashed?: boolean;
  thick?: boolean;
  style?: DiagramStyle;
}
export interface DiagramGroupData {
  id: string;
  label: string;
  group?: string;
  direction?: Direction;
}
export interface DiagramTask {
  id: string;
  label: string;
  section?: string;
  start: number;
  end: number;
  status?: "done" | "active" | "crit" | "milestone";
  after?: string;
}
export interface DiagramChartData {
  yAxisTitle?: string;
  labels: readonly string[];
  series: readonly {
    name: string;
    values: readonly number[];
    type: "bar" | "line" | "pie";
  }[];
  min?: number;
  max?: number;
}
export interface DiagramData {
  kind?: DiagramKind;
  title?: string;
  direction?: Direction;
  nodes: readonly DiagramNodeData[];
  edges: readonly DiagramEdgeData[];
  groups?: readonly DiagramGroupData[];
  tasks?: readonly DiagramTask[];
  chart?: DiagramChartData;
}
export interface Point {
  x: number;
  y: number;
}
export interface Bounds extends Point {
  width: number;
  height: number;
}
export interface PositionedNode extends Bounds {
  node: DiagramNodeData;
}
export interface PositionedGroup extends Bounds {
  group: DiagramGroupData;
  labelX?: number;
}
export interface PositionedEdge {
  edge: DiagramEdgeData;
  points: Point[];
  curve?: [Point, Point];
  label?: Bounds;
  startLabel?: Bounds;
  endLabel?: Bounds;
}
export interface DiagramLayout {
  nodes: PositionedNode[];
  groups: PositionedGroup[];
  edges: PositionedEdge[];
  width: number;
  height: number;
}
export interface DiagramTextMetrics {
  width: (text: string, weight?: number) => number;
  baseline: (text: string, weight?: number) => number;
  lineHeight: number;
  fontSize: number;
}
export interface DiagramViewProps {
  className?: string;
  style?: CSSProperties;
}
