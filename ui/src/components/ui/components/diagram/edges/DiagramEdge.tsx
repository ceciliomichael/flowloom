import type { ElementProps } from "../../../utilities/types";
import type { Marker, Point, PositionedEdge } from "../types";
import s from "../Diagram.module.css";

const markerNames: Marker[] = [
  "arrow",
  "open",
  "triangle",
  "diamond",
  "filled-diamond",
  "crow",
  "one",
  "optional",
  "many",
  "zero-many",
  "zero-one",
  "one-many",
];
// The filled marker is anchored half a unit inside its base so the shaft
// meets it seamlessly. The actual tip remains at the layout endpoint.
export const filledArrowInset = 6.5;
export interface DiagramMarkersProps extends ElementProps<"defs", "children"> {
  prefix: string;
}
export function DiagramMarkers({ prefix, ...props }: DiagramMarkersProps) {
  return (
    <defs {...props}>
      {markerNames.map((name) => (
        <marker
          key={name}
          id={prefix + "-" + name}
          viewBox="-2 -8 22 16"
          markerWidth={22}
          markerHeight={16}
          refX={name === "arrow" ? 19 - filledArrowInset : 19}
          refY={0}
          orient="auto-start-reverse"
          markerUnits="userSpaceOnUse"
          overflow="visible"
        >
          <g
            className={s.relationshipMarker}
            stroke="context-stroke"
            fill="none"
          >
            {name === "arrow" ? (
              <path d="M12 -4L19 0L12 4Z" fill="context-stroke" stroke="none" />
            ) : name === "open" ? (
              <path d="M12 -4L19 0L12 4" />
            ) : name === "triangle" ? (
              <path className={s.markerSurface} d="M7 -6L19 0L7 6Z" />
            ) : name === "diamond" || name === "filled-diamond" ? (
              <path
                className={name === "diamond" ? s.markerSurface : undefined}
                d="M5 0L12 -5L19 0L12 5Z"
                fill={name === "filled-diamond" ? "context-stroke" : undefined}
              />
            ) : (
              <>
                {name === "one" && <path d="M9 -6V6M16 -6V6" />}
                {name === "one-many" && <path d="M4 -6V6" />}
                {(name === "crow" ||
                  name === "many" ||
                  name === "one-many" ||
                  name === "zero-many") && (
                  <path d="M4 0H19M10 0L19 -6.5M10 0L19 6.5" />
                )}
                {(name === "one" ||
                  name === "zero-one" ||
                  name === "optional") && <path d="M4 0H19" />}
                {(name === "optional" ||
                  name === "zero-one" ||
                  name === "zero-many") && (
                  <circle className={s.markerSurface} cx={4} cy={0} r={3.5} />
                )}
                {name === "zero-one" && <path d="M16 -6V6" />}
              </>
            )}
          </g>
        </marker>
      ))}
    </defs>
  );
}
function insetEndpoint(point: Point, toward: Point) {
  const length = Math.hypot(toward.x - point.x, toward.y - point.y);
  if (!length) return { x: 0, y: 0 };
  return {
    x: ((toward.x - point.x) * filledArrowInset) / length,
    y: ((toward.y - point.y) * filledArrowInset) / length,
  };
}

function shaftGeometry(edge: PositionedEdge) {
  const points = edge.points.map((point) => ({ ...point }));
  const curve = edge.curve?.map((point) => ({ ...point })) as
    | [Point, Point]
    | undefined;
  if (points.length < 2) return { points, curve };
  const trim = (start: boolean) => {
    const index = start ? 0 : points.length - 1;
    const handle = curve?.[start ? 0 : 1];
    const adjacent = handle ?? points[start ? 1 : index - 1];
    const shift = insetEndpoint(points[index], adjacent);
    points[index].x += shift.x;
    points[index].y += shift.y;
    if (handle) {
      handle.x += shift.x;
      handle.y += shift.y;
    }
  };
  if (edge.edge.start === "arrow") trim(true);
  if (edge.edge.end === "arrow") trim(false);
  return { points, curve };
}
function pathFor(points: Point[], curve?: [Point, Point]) {
  if (!points.length) return "";
  let path = `M${points[0].x} ${points[0].y}`;
  if (curve) {
    const [p, q] = curve;
    const end = points.at(-1)!;
    return path + `C${p.x} ${p.y} ${q.x} ${q.y} ${end.x} ${end.y}`;
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      c = points[i + 1];
    if (!c) {
      path += `L${b.x} ${b.y}`;
      break;
    }
    const before = Math.hypot(b.x - a.x, b.y - a.y),
      after = Math.hypot(c.x - b.x, c.y - b.y);
    const radius = Math.min(10, before / 2, after / 2);
    if (!radius) {
      path += `L${b.x} ${b.y}`;
      continue;
    }
    const p = {
      x: b.x + ((a.x - b.x) * radius) / before,
      y: b.y + ((a.y - b.y) * radius) / before,
    };
    const q = {
      x: b.x + ((c.x - b.x) * radius) / after,
      y: b.y + ((c.y - b.y) * radius) / after,
    };
    path += `L${p.x} ${p.y}Q${b.x} ${b.y} ${q.x} ${q.y}`;
  }
  return path;
}
export interface DiagramEdgeProps extends ElementProps<"path", "d"> {
  edge: PositionedEdge;
  markerPrefix: string;
}
export function DiagramEdge({
  edge,
  markerPrefix,
  className,
  ...props
}: DiagramEdgeProps) {
  const style = edge.edge.style;
  const { start, end, dashed, thick } = edge.edge;
  const shaft = shaftGeometry(edge);
  return (
    <path
      {...props}
      className={[s.edge, className].filter(Boolean).join(" ")}
      data-edge-from={edge.edge.from}
      data-edge-to={edge.edge.to}
      d={pathFor(shaft.points, shaft.curve)}
      markerStart={start ? `url(#${markerPrefix}-${start})` : undefined}
      markerEnd={end ? `url(#${markerPrefix}-${end})` : undefined}
      style={{
        ...props.style,
        stroke: style?.stroke,
        strokeWidth:
          style?.strokeWidth ?? (thick ? 2.5 : props.style?.strokeWidth),
        strokeDasharray: style?.dash ?? (dashed ? "5 4" : undefined),
      }}
    />
  );
}
