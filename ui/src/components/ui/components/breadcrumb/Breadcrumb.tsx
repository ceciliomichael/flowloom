import type { ReactNode } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import { Chevron } from "../../utilities/Chevron";
import { Tooltip } from "../tooltip/Tooltip";
import s from "./Breadcrumb.module.css";
export interface BreadcrumbItem {
  label: string;
  href?: string;
}
export interface BreadcrumbProps extends RootProps<"nav"> {
  items: BreadcrumbItem[];
  label?: string;
  separator?: ReactNode;
  maxItems?: number;
}
export function Breadcrumb({
  items,
  label = "Breadcrumb",
  separator,
  maxItems,
  className,
  ...props
}: BreadcrumbProps) {
  const limit = Math.max(3, Math.floor(maxItems ?? items.length));
  const hidden = items.length > limit;
  const visible = hidden
    ? [items[0], null, ...items.slice(-(limit - 2))]
    : items;
  return (
    <nav
      {...props}
      aria-label={props["aria-label"] ?? label}
      className={cx(s.nav, className)}
    >
      <ol>
        {visible.map((item, i) => (
          <li key={i}>
            {i > 0 &&
              (separator == null ? (
                <Chevron className={s.separator} />
              ) : (
                <span className={s.customSeparator} aria-hidden="true">
                  {separator}
                </span>
              ))}
            {item === null ? (
              <Tooltip content={items
                  .slice(1, items.length - (limit - 2))
                  .map((item) => item.label)
                  .join(" / ")}>
                <span aria-label="Intermediate pages omitted">…</span>
              </Tooltip>
            ) : i === visible.length - 1 ? (
              <span className={s.text} aria-current="page">
                {item.label}
              </span>
            ) : item.href ? (
              <a className={s.text} href={item.href}>
                {item.label}
              </a>
            ) : (
              <span className={s.text}>{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
