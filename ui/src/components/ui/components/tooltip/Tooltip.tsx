"use client";
import {
  cloneElement,
  Fragment,
  isValidElement,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import { useFloatingLayer } from "../../utilities/useFloatingLayer";
import s from "./Tooltip.module.css";
export interface TooltipProps extends RootProps<"span", "content"> {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}
export function Tooltip({
  content,
  children,
  side = "top",
  align = "center",
  className,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}: TooltipProps) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = !dismissed && (hovered || focused);
  useFloatingLayer(anchor, tip, open, { side, align, gap: 8 });
  const child =
    isValidElement<{ tabIndex?: number; "aria-describedby"?: string }>(
      children,
    ) && children.type !== Fragment
      ? children
      : null;
  const trigger = child
    ? cloneElement(child, {
        tabIndex: child.props.tabIndex ?? 0,
        "aria-describedby": [child.props["aria-describedby"], id]
          .filter(Boolean)
          .join(" "),
      })
    : children;
  return (
    <span
      {...props}
      className={cx(s.wrap, className)}
      data-open={open}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (!e.defaultPrevented && e.pointerType !== "touch") {
          setHovered(true);
          setDismissed(false);
        }
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        setHovered(false);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setFocused(true);
          setDismissed(false);
        }
      }}
      onBlur={(e) => {
        onBlur?.(e);
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!e.defaultPrevented && e.key === "Escape" && open) {
          e.preventDefault();
          e.stopPropagation();
          setDismissed(true);
        }
      }}
    >
      <span
        ref={anchor}
        className={s.anchor}
        tabIndex={child ? undefined : 0}
        aria-describedby={child ? undefined : id}
      >
        {trigger}
      </span>
      <span
        ref={tip}
        id={id}
        role="tooltip"
        className={s.tip}
        data-side={side}
        data-align={align}
      >
        {content}
      </span>
    </span>
  );
}
