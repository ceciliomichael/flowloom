"use client";
import type { SelectHTMLAttributes, Ref } from "react";
import type { ControlSize, FieldVariant } from "../../utilities/types";
import { cx } from "../../utilities/classes";
import { Chevron } from "../../utilities/Chevron";
import s from "./Select.module.css";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}
export interface SelectProps
  extends Omit<
    SelectHTMLAttributes<HTMLSelectElement>,
    "children" | "value" | "defaultValue" | "multiple" | "size"
  > {
  label: string;
  size?: ControlSize;
  variant?: FieldVariant;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  ref?: Ref<HTMLSelectElement>;
}
export function Select({
  label,
  size = "md",
  variant = "default",
  options,
  value,
  defaultValue,
  onChange,
  onValueChange,
  placeholder,
  className,
  ref,
  ...props
}: SelectProps) {
  return (
    <span className={s.wrap}>
      <select
        {...props}
        ref={ref}
        className={cx(s.field, s[size], s[variant], className)}
        aria-label={props["aria-label"] ?? label}
        value={value}
        defaultValue={
          value === undefined
            ? (defaultValue ?? (placeholder !== undefined ? "" : undefined))
            : undefined
        }
        onChange={(e) => {
          onChange?.(e);
          onValueChange?.(e.currentTarget.value);
        }}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      <Chevron className={s.chevron} />
    </span>
  );
}
