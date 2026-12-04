"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "../../utilities/classes";
import type { RootProps, OpenState } from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import { useMergedRef } from "../../utilities/useMergedRef";
import { Button, IconButton, type ButtonProps } from "../button/Button";
import { Chevron } from "../../utilities/Chevron";
import { useFloatingLayer } from "../../utilities/useFloatingLayer";
import s from "./DropdownMenu.module.css";
export interface MenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  icon?: ReactNode;
}
export interface DropdownMenuProps
  extends RootProps<"div", "onChange">,
    OpenState {
  label: string;
  items: MenuItem[];
  disabled?: boolean;
  triggerContent?: ReactNode;
  iconOnly?: boolean;
  triggerProps?: Omit<ButtonProps, "children" | "ref" | "onClick">;
  align?: "start" | "end";
}
export function DropdownMenu({
  label,
  items,
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  disabled,
  triggerContent,
  iconOnly = false,
  triggerProps,
  align = "start",
  className,
  ref,
  onBlur,
  ...props
}: DropdownMenuProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRef(root, ref);
  const trigger = useRef<HTMLButtonElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useControllableState(
    controlled,
    defaultOpen,
    onOpenChange,
  );
  useFloatingLayer(
    trigger,
    menu,
    open && !disabled && !triggerProps?.disabled,
    { align },
  );
  const [active, setActive] = useState(() =>
    items.findIndex((item) => !item.disabled),
  );
  function show(last = false) {
    let index = last ? items.length - 1 : 0;
    const step = last ? -1 : 1;
    while (index >= 0 && index < items.length && items[index].disabled)
      index += step;
    if (disabled || index < 0 || index >= items.length) return;
    setActive(index);
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (open && !disabled && !triggerProps?.disabled && active >= 0)
      refs.current[active]?.focus();
  }, [open, active, disabled, triggerProps?.disabled]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open, setOpen]);
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const step = e.key === "ArrowUp" || e.key === "End" ? -1 : 1;
    let next = e.key === "Home" ? -1 : e.key === "End" ? items.length : active;
    for (let i = 0; i < items.length; i++) {
      next = (next + step + items.length) % items.length;
      if (!items[next].disabled) {
        setActive(next);
        break;
      }
    }
  }
  const iconTrigger = iconOnly && triggerContent != null;
  const buttonProps: ButtonProps = {
    ...triggerProps,
    ref: trigger,
    "aria-label": triggerProps?.["aria-label"] ?? label,
    "aria-haspopup": "menu",
    "aria-expanded": open && !disabled,
    "aria-controls": open && !disabled ? id : undefined,
    disabled:
      disabled ||
      triggerProps?.disabled ||
      !items.some((item) => !item.disabled),
    onClick: () => {
      if (open) close();
      else show();
    },
    onKeyDown: (e) => {
      triggerProps?.onKeyDown?.(e);
      if (e.defaultPrevented) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        show(e.key === "ArrowUp");
      }
    },
  };
  return (
    <div
      {...props}
      ref={mergedRef}
      className={cx(s.root, className)}
      onBlur={(e) => {
        onBlur?.(e);
        if (e.defaultPrevented) return;
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
    >
      {iconTrigger ? (
        <IconButton {...buttonProps} label={label}>
          {triggerContent}
        </IconButton>
      ) : (
        <Button {...buttonProps}>
          {triggerContent ?? (
            <>
              <span className={s.label} title={label}>
                {label}
              </span>
              <Chevron className={s.chevron} />
            </>
          )}
        </Button>
      )}
      {open && !disabled && !triggerProps?.disabled && (
        <div
          id={id}
          role="menu"
          ref={menu}
          aria-label={label}
          onKeyDown={key}
          className={s.menu}
          data-align={align}
        >
          <div className={s.scroll} role="presentation">
            {items.map((item, i) => (
              <button
                key={item.id}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                tabIndex={-1}
                data-danger={item.danger}
                onFocus={() => setActive(i)}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.icon && (
                  <span className={s.icon} aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className={s.label} title={item.label}>
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
