import type { ElementProps } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Card.module.css";
export type CardProps = ElementProps<"div">;
export function Card({ className, ...props }: CardProps) {
  return <div className={cx(s.card, className)} {...props} />;
}
