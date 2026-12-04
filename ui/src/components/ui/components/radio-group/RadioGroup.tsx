"use client";
import { useId } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps, ValueState } from "../../utilities/types";
import s from "./RadioGroup.module.css";
export interface RadioOption {
  value: string;
  label: string;
  disabled?: boolean;
}
export interface RadioGroupProps
  extends RootProps<"fieldset", "onChange">,
    ValueState<string> {
  label: string;
  options: RadioOption[];
  name?: string;
  description?: string;
  disabled?: boolean;
}
export function RadioGroup({
  label,
  value: controlled,
  defaultValue = "",
  options,
  onValueChange,
  name,
  description,
  disabled,
  className,
  ...props
}: RadioGroupProps) {
  const id = useId();
  return (
    <fieldset
      {...props}
      className={cx(s.group, className)}
      disabled={disabled}
      aria-describedby={
        [
          props["aria-describedby"],
          description ? id + "-description" : undefined,
        ]
          .filter(Boolean)
          .join(" ") || undefined
      }
    >
      <legend>{label}</legend>
      {description && (
        <p id={id + "-description"} className={s.description}>
          {description}
        </p>
      )}
      {options.map((option) => (
        <label key={option.value} className={s.option}>
          <input
            type="radio"
            name={name ?? id}
            value={option.value}
            checked={
              controlled === undefined ? undefined : controlled === option.value
            }
            defaultChecked={
              controlled === undefined
                ? defaultValue === option.value
                : undefined
            }
            disabled={option.disabled}
            onChange={() => onValueChange?.(option.value)}
          />
          <span className={s.text}>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
