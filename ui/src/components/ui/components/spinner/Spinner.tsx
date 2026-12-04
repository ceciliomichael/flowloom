import { cx } from "../../utilities/classes";
import type { RootProps, ControlSize } from "../../utilities/types";
import s from "./Spinner.module.css";
export interface SpinnerProps extends RootProps<"span"> {
  label?: string;
  size?: ControlSize;
}
export function Spinner({
  label = "Loading",
  size = "md",
  className,
  ...props
}: SpinnerProps) {
  return (
    <span
      {...props}
      role="status"
      aria-label={props["aria-label"] ?? label}
      className={cx(s.spinner, s[size], className)}
    />
  );
}
