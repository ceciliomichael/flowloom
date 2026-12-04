import type { ReactNode } from "react";
import type { ElementProps, Tone } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Badge.module.css";
export interface BadgeProps extends ElementProps<"span"> {
  tone?: Tone;
  variant?: "soft" | "solid" | "outline" | "ghost";
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}
export function Badge({
  tone = "neutral",
  variant = "soft",
  leadingIcon,
  trailingIcon,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cx(s.badge, s[tone], className)}
      {...props}
      data-variant={variant}
    >
      {leadingIcon && (
        <span className={s.icon} aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      <span
        className={s.label}
        title={typeof children === "string" ? children : undefined}
      >
        {children}
      </span>
      {trailingIcon && (
        <span className={s.icon} aria-hidden="true">
          {trailingIcon}
        </span>
      )}
    </span>
  );
}
