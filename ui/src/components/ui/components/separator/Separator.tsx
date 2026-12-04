import type { RootProps } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Separator.module.css";

export interface SeparatorProps extends RootProps<"div"> {
  orientation?: "horizontal" | "vertical";
  decorative?: boolean;
}
export function Separator({
  orientation = "horizontal",
  decorative = false,
  className,
  ...props
}: SeparatorProps) {
  return (
    <div
      {...props}
      className={cx(s.separator, className)}
      data-orientation={orientation}
      role={decorative ? "presentation" : "separator"}
      aria-orientation={decorative ? undefined : orientation}
    />
  );
}
