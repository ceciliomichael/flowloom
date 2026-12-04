import type { ReactNode } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import s from "./EmptyState.module.css";
export interface EmptyStateProps extends RootProps<"div", "title"> {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div {...props} className={cx(s.root, className)}>
      {icon && (
        <span className={s.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className={s.action}>{action}</div>}
    </div>
  );
}
