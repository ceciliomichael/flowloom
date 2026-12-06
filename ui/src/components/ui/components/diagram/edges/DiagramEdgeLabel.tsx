import type { ElementProps } from "../../../utilities/types";
import type { DiagramTextMetrics, PositionedEdge } from "../types";
import { wrapText } from "../layout/textMetrics";
import { placeMultiplicity } from "../layout/edgeLabelLayout";
import { DiagramText } from "../nodes/DiagramNode";
import s from "../Diagram.module.css";
export interface DiagramEdgeLabelProps extends ElementProps<"g", "children"> {
  edge: PositionedEdge;
  metrics: DiagramTextMetrics;
}
export function DiagramEdgeLabel({
  edge,
  metrics,
  ...props
}: DiagramEdgeLabelProps) {
  const { label } = edge;
  const text = edge.edge.label;
  const tone = /^(yes|true)(?:$|:)/i.test(text ?? "")
    ? "success"
    : /^(no|false)(?:$|:)/i.test(text ?? "")
      ? "danger"
      : "neutral";
  const endpoint = (end: boolean) => {
    const value = end ? edge.edge.endLabel : edge.edge.startLabel;
    if (!value || edge.points.length < 2) return null;
    const box =
      (end ? edge.endLabel : edge.startLabel) ??
      placeMultiplicity(edge, end, [], [edge], [], metrics);
    if (!box) return null;
    return (
      <g data-multiplicity={value} transform={`translate(${box.x} ${box.y})`}>
        <rect className={s.badgeBase} width={box.width} height={box.height} />
        <rect
          className={s.multiplicity}
          width={box.width}
          height={box.height}
        />
        <DiagramText
          lines={[value]}
          centerX={box.width / 2}
          centerY={box.height / 2}
          metrics={metrics}
          weight={500}
          className={s.badgeText}
        />
      </g>
    );
  };
  return (
    <g {...props}>
      {label && text && (
        <g
          data-edge-label={text}
          data-tone={tone}
          transform={`translate(${label.x} ${label.y})`}
        >
          <rect
            className={s.badgeBase}
            width={label.width}
            height={label.height}
          />
          <rect className={s.badge} width={label.width} height={label.height} />
          <DiagramText
            lines={wrapText(text, metrics, 180, 500)}
            centerX={label.width / 2}
            centerY={label.height / 2}
            metrics={metrics}
            weight={500}
            className={s.badgeText}
          />
        </g>
      )}
      {endpoint(false)}
      {endpoint(true)}
    </g>
  );
}
