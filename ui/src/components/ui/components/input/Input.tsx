"use client";
import type {
  InputHTMLAttributes,
  TextareaHTMLAttributes,
  ReactNode,
  Ref,
} from "react";
import type { ControlSize } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import s from "./Input.module.css";
export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: ControlSize;
  htmlSize?: number;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  ref?: Ref<HTMLInputElement>;
  onValueChange?: (value: string) => void;
}
export function Input({
  className,
  size = "md",
  htmlSize,
  leadingIcon,
  trailingIcon,
  ref,
  onChange,
  onValueChange,
  ...props
}: InputProps) {
  const field = (
    <input
      ref={ref}
      size={htmlSize}
      className={cx(
        s.field,
        s[size],
        !!leadingIcon && s.leading,
        !!trailingIcon && s.trailing,
        className,
      )}
      {...props}
      onChange={(event) => {
        onChange?.(event);
        onValueChange?.(event.currentTarget.value);
      }}
    />
  );
  if (!leadingIcon && !trailingIcon) return field;
  return (
    <span className={s.wrap}>
      {leadingIcon && (
        <span className={cx(s.icon, s.start)} aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      {field}
      {trailingIcon && (
        <span className={cx(s.icon, s.end)} aria-hidden="true">
          {trailingIcon}
        </span>
      )}
    </span>
  );
}
export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
  onValueChange?: (value: string) => void;
}
export function Textarea({
  className,
  onChange,
  onValueChange,
  ...props
}: TextareaProps) {
  return (
    <textarea
      className={cx(s.field, s.textarea, className)}
      {...props}
      onChange={(event) => {
        onChange?.(event);
        onValueChange?.(event.currentTarget.value);
      }}
    />
  );
}
