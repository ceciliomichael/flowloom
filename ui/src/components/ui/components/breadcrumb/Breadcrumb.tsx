import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import { Chevron } from "../../utilities/Chevron";
import s from "./Breadcrumb.module.css";
export interface BreadcrumbItem {
  label: string;
  href?: string;
}
export interface BreadcrumbProps extends RootProps<"nav"> {
  items: BreadcrumbItem[];
  label?: string;
}
export function Breadcrumb({
  items,
  label = "Breadcrumb",
  className,
  ...props
}: BreadcrumbProps) {
  return (
    <nav
      {...props}
      aria-label={props["aria-label"] ?? label}
      className={cx(s.nav, className)}
    >
      <ol>
        {items.map((item, i) => (
          <li key={i}>
            {i > 0 && <Chevron className={s.separator} />}
            {i === items.length - 1 ? (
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
