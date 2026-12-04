import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import s from "./Progress.module.css";
export interface ProgressProps extends RootProps<"div"> {
  value: number;
  max?: number;
  label: string;
  showValue?: boolean;
}
export function Progress({
  value,
  max = 100,
  label,
  showValue = true,
  className,
  ...props
}: ProgressProps) {
  const limit = Math.max(1, max);
  const current = Math.max(0, Math.min(limit, value));
  return (
    <div {...props} className={cx(s.root, className)}>
      <div className={s.label}>
        <span>{label}</span>
        {showValue && <span>{Math.round((current / limit) * 100)}%</span>}
      </div>
      <progress aria-label={label} value={current} max={limit} />
    </div>
  );
}
