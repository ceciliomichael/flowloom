"use client";
import { Button } from "../button/Button";
import { cx } from "../../utilities/classes";
import type { ControlSize, RootProps } from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import s from "./Pagination.module.css";
export interface PaginationProps extends RootProps<"nav", "onChange"> {
  page?: number;
  defaultPage?: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
  variant?: "default" | "outline" | "ghost";
  size?: ControlSize;
}
export function Pagination({
  page: controlled,
  defaultPage = 1,
  totalPages,
  onPageChange,
  className,
  variant = "default",
  size = "sm",
  ...props
}: PaginationProps) {
  const [page, setPage] = useControllableState(
    controlled,
    defaultPage,
    onPageChange,
  );
  const total = Math.max(1, Math.floor(totalPages));
  const current = Math.min(total, Math.max(1, Math.floor(page)));
  const pages = [
    ...new Set(
      [1, current - 1, current, current + 1, total].filter(
        (p) => p >= 1 && p <= total,
      ),
    ),
  ].sort((a, b) => a - b);
  return (
    <nav
      {...props}
      aria-label={props["aria-label"] ?? "Pagination"}
      className={cx(s.nav, className)}
      data-size={size}
      data-variant={variant}
    >
      <Button
        size={size}
        variant={variant === "default" ? "secondary" : variant}
        disabled={current <= 1}
        onClick={() => setPage(current - 1)}
      >
        Previous
      </Button>
      {pages.map((p, i) => (
        <span key={p} className={s.item}>
          {i > 0 && p - pages[i - 1] > 1 && <span aria-hidden="true">…</span>}
          <Button
            size={size}
            variant={
              p === current
                ? "primary"
                : variant === "outline"
                  ? "outline"
                  : "ghost"
            }
            aria-current={p === current ? "page" : undefined}
            aria-label={"Page " + p}
            onClick={() => setPage(p)}
          >
            {p}
          </Button>
        </span>
      ))}
      <Button
        size={size}
        variant={variant === "default" ? "secondary" : variant}
        disabled={current >= total}
        onClick={() => setPage(current + 1)}
      >
        Next
      </Button>
    </nav>
  );
}
