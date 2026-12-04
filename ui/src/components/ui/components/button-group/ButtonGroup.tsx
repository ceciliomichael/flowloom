import type { ReactNode } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import s from "./ButtonGroup.module.css";
export interface ButtonGroupProps extends RootProps<"div"> {
  children: ReactNode;
  label: string;
  orientation?: "horizontal" | "vertical";
}
export function ButtonGroup({
  children,
  label,
  orientation = "horizontal",
  className,
  ...props
}: ButtonGroupProps) {
  return (
    <div
      {...props}
      role="group"
      aria-label={props["aria-label"] ?? label}
      className={cx(s.group, s[orientation], className)}
    >
      {children}
    </div>
  );
}
