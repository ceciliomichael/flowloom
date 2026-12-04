import type { RootProps } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Skeleton.module.css";
export type SkeletonProps = RootProps<"div">;
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div {...props} aria-hidden="true" className={cx(s.skeleton, className)} />
  );
}
