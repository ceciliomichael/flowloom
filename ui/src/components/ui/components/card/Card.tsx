import type { ElementProps } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Card.module.css";
export interface CardProps extends ElementProps<"div"> {
  variant?: "default" | "outline" | "flat" | "recessed";
}
export function Card({ className, variant = "default", ...props }: CardProps) {
  return (
    <div className={cx(s.card, className)} {...props} data-variant={variant} />
  );
}
