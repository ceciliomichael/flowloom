import type { ElementProps } from "../../../utilities/types";
import type { DiagramTextMetrics, PositionedGroup } from "../types";
import { DiagramText } from "./DiagramNode";
import s from "../Diagram.module.css";
export interface DiagramGroupProps extends ElementProps<"g", "children"> {
  group: PositionedGroup;
  metrics: DiagramTextMetrics;
}
export function DiagramGroup({ group, metrics, ...props }: DiagramGroupProps) {
  return (
    <g
      {...props}
      transform={`translate(${group.x} ${group.y})`}
      data-group-id={group.group.id}
    >
      <rect className={s.group} width={group.width} height={group.height} />
      <DiagramText
        lines={[group.group.label]}
        centerX={group.labelX ?? group.width / 2}
        centerY={metrics.lineHeight / 2 + 10}
        metrics={metrics}
        weight={600}
      />
    </g>
  );
}
