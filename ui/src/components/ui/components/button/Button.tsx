"use client";
import {
  Children,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import type { ControlSize } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Button.module.css";
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "secondary"
    | "ghost"
    | "destructive"
    | "outline"
    | "link";
  size?: ControlSize;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}
export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  children,
  leadingIcon,
  trailingIcon,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(s.button, s[variant], s[size], className)}
      {...props}
    >
      {leadingIcon && (
        <span className={s.slot} aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      {Children.map(children, (child) =>
        typeof child === "string" || typeof child === "number" ? (
          <span
            className={s.label}
            title={typeof child === "string" ? child : undefined}
          >
            {child}
          </span>
        ) : (
          child
        ),
      )}
      {trailingIcon && (
        <span className={s.slot} aria-hidden="true">
          {trailingIcon}
        </span>
      )}
    </button>
  );
}
export interface IconButtonProps
  extends Omit<ButtonProps, "leadingIcon" | "trailingIcon" | "children"> {
  label: string;
  children: ReactNode;
}
export function IconButton({
  label,
  children,
  className,
  ...props
}: IconButtonProps) {
  return (
    <Button aria-label={label} className={cx(s.icon, className)} {...props}>
      {children}
    </Button>
  );
}
