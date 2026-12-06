import type { Bounds, Marker, Point, PositionedNode } from "../types";

export type Side = "top" | "bottom" | "left" | "right";
export const sides: Side[] = ["top", "bottom", "left", "right"];
export const opposite: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};
export const center = (bounds: Bounds): Point => ({
  x: bounds.x + bounds.width / 2,
  y: bounds.y + bounds.height / 2,
});
export function nodeType(bounds: Bounds) {
  return "node" in bounds ? (bounds as PositionedNode).node.type : undefined;
}
export function extend(point: Point, side: Side, distance: number): Point {
  return {
    x:
      point.x + (side === "left" ? -distance : side === "right" ? distance : 0),
    y:
      point.y + (side === "top" ? -distance : side === "bottom" ? distance : 0),
  };
}
export function connectionSides(bounds: Bounds): Side[] {
  return nodeType(bounds) === "actor" ? ["left", "right"] : sides;
}

// Offset is a fraction of the half-width/height along the face. All ports
// lie on the actual outline; the outer stub remains outside the full bounds.
export function connectionPort(
  bounds: Bounds,
  side: Side,
  offset = 0,
  clearance = 0,
) {
  const c = center(bounds);
  const horizontal = side === "left" || side === "right";
  const halfMain = (horizontal ? bounds.width : bounds.height) / 2;
  const halfCross = (horizontal ? bounds.height : bounds.width) / 2;
  const type = nodeType(bounds);
  let cross = halfCross * offset;
  let main = halfMain;
  if (type === "actor" && horizontal) {
    cross = 32 - bounds.height / 2;
    main = 0;
  } else if (
    type === "circle" ||
    type === "usecase" ||
    type === "start" ||
    type === "end"
  ) {
    main = halfMain * Math.sqrt(1 - offset * offset);
    if (type === "end") main -= 1;
  } else if (type === "decision") {
    main = halfMain * (1 - Math.abs(offset));
  } else if (type === "input") {
    if (horizontal)
      main =
        halfMain - 8 + ((side === "left" ? cross : -cross) * 8) / halfCross;
  } else if (type === "asymmetric" && side === "left") {
    main = halfMain - 16 * (1 - Math.abs(offset));
  } else if (type === "database") {
    if (!horizontal) main = halfMain - 12 + 12 * Math.sqrt(1 - offset * offset);
    else cross = Math.max(-halfCross + 12, Math.min(halfCross - 12, cross));
  } else if (type === "terminal" && horizontal) {
    const radius = Math.min(bounds.height / 2, bounds.width / 2);
    main =
      halfMain -
      radius +
      Math.sqrt(Math.max(0, radius * radius - cross * cross));
  } else {
    // Keep rectangular ports on the straight portion, outside rounded corners.
    const radius = Math.min(14, halfMain, halfCross);
    cross = Math.max(-halfCross + radius, Math.min(halfCross - radius, cross));
  }
  const sign = side === "left" || side === "top" ? -1 : 1;
  const point = horizontal
    ? { x: c.x + sign * main, y: c.y + cross }
    : { x: c.x + cross, y: c.y + sign * main };
  return extend(point, side, clearance);
}

export function portStub(
  bounds: Bounds,
  side: Side,
  point: Point,
  distance: number,
): Point {
  if (side === "left") return { x: bounds.x - distance, y: point.y };
  if (side === "right")
    return { x: bounds.x + bounds.width + distance, y: point.y };
  if (side === "top") return { x: point.x, y: bounds.y - distance };
  return { x: point.x, y: bounds.y + bounds.height + distance };
}

// Cardinality symbols terminate on the entity face, not in the arrowhead gap.
// Keep the entire fork on the straight section of a rounded entity outline.
export function relationshipPort(
  bounds: Bounds,
  side: Side,
  offset: number,
  marker?: Marker,
) {
  const cardinality =
    marker !== undefined &&
    [
      "crow",
      "many",
      "one",
      "optional",
      "zero-many",
      "zero-one",
      "one-many",
    ].includes(marker);
  if (!cardinality)
    return connectionPort(bounds, side, offset, marker ? 3 : 0.75);
  const halfCross =
    (side === "left" || side === "right" ? bounds.height : bounds.width) / 2;
  const halfMain =
    (side === "left" || side === "right" ? bounds.width : bounds.height) / 2;
  if (nodeType(bounds) === "entity") {
    const radius = Math.min(14, halfCross, halfMain);
    const limit = Math.max(0, halfCross - radius - 7.5) / (halfCross || 1);
    offset = Math.max(-limit, Math.min(limit, offset));
  }
  return connectionPort(bounds, side, offset, 0);
}
