"use client";
import { Button, IconButton, type ButtonProps } from "../button/Button";
import { cx } from "../../utilities/classes";
import { useControllableState } from "../../utilities/useControllableState";
import s from "./Toggle.module.css";
export interface ToggleProps
  extends Omit<ButtonProps, "variant" | "onClick" | "aria-pressed"> {
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  label?: string;
  iconOnly?: boolean;
  variant?: "ghost" | "outline";
}
export function Toggle({
  pressed: controlled,
  defaultPressed = false,
  onPressedChange,
  label,
  iconOnly = false,
  variant = "ghost",
  className,
  children,
  ...props
}: ToggleProps) {
  const [pressed, setPressed] = useControllableState(
    controlled,
    defaultPressed,
    onPressedChange,
  );
  const shared = {
    ...props,
    variant:
      variant === "outline" ? ("secondary" as const) : ("ghost" as const),
    className: cx(s.toggle, className),
    "aria-pressed": pressed,
    onClick: () => setPressed(!pressed),
  };
  return iconOnly && label ? (
    <IconButton {...shared} label={label}>
      {children}
    </IconButton>
  ) : (
    <Button {...shared} aria-label={label ?? props["aria-label"]}>
      {children ?? label}
    </Button>
  );
}
