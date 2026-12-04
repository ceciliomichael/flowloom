import type { ElementProps, Tone } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Badge.module.css";
export interface BadgeProps extends ElementProps<"span"> {
  tone?: Tone;
}
export function Badge({
  tone = "neutral",
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cx(s.badge, s[tone], className)} {...props}>
      <span
        className={s.label}
        title={typeof children === "string" ? children : undefined}
      >
        {children}
      </span>
    </span>
  );
}
