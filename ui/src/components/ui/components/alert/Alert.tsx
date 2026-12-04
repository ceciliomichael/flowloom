import type { ReactNode } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps, Tone } from "../../utilities/types";
import s from "./Alert.module.css";
export interface AlertProps extends RootProps<"div", "title"> {
  title: string;
  children?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
}
export function Alert({
  title,
  children,
  tone = "neutral",
  icon,
  className,
  ...props
}: AlertProps) {
  return (
    <div
      {...props}
      role={props.role ?? (tone === "danger" ? "alert" : "status")}
      className={cx(s.alert, s[tone], className)}
    >
      <strong>
        {icon && (
          <span className={s.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={s.title}>{title}</span>
      </strong>
      {children && <div>{children}</div>}
    </div>
  );
}
