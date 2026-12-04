"use client";
import { Dropdown } from "../dropdown/Dropdown";
import { cx } from "../../utilities/classes";
import type {
  RootProps,
  ValueState,
  ControlSize,
  FieldVariant,
} from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import { useFormReset } from "../../utilities/useFormReset";
import { useRef } from "react";
import s from "./TimePicker.module.css";
export interface TimePickerProps
  extends RootProps<"div", "onChange">,
    ValueState<string> {
  label: string;
  name?: string;
  form?: string;
  format?: "12h" | "24h";
  minuteStep?: number;
  size?: ControlSize;
  variant?: FieldVariant;
  disabled?: boolean;
}
const pad = (value: number) => String(value).padStart(2, "0");
export function TimePicker({
  value: controlled,
  defaultValue = "09:00",
  onValueChange,
  label,
  name,
  form,
  format = "12h",
  minuteStep = 1,
  size = "md",
  variant = "default",
  disabled,
  className,
  ...props
}: TimePickerProps) {
  const [value, setValue, reset] = useControllableState(
    controlled,
    defaultValue,
    onValueChange,
  );
  const input = useRef<HTMLInputElement>(null);
  useFormReset(input, reset, form);
  const [hour, minute] = /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? value.split(":").map(Number)
    : [0, 0];
  const step = Math.max(1, Math.min(60, Math.floor(minuteStep) || 1));
  const minutes = [
    ...new Set([
      ...Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step),
      minute,
    ]),
  ].sort((a, b) => a - b);
  const twelve = format === "12h";
  const hours = Array.from({ length: twelve ? 12 : 24 }, (_, i) => ({
    value: String(i),
    label: pad(twelve ? i || 12 : i),
  }));
  function change(h: number, m: number) {
    setValue(pad(h) + ":" + pad(m));
  }
  return (
    <div
      {...props}
      role="group"
      aria-label={props["aria-label"] ?? label}
      className={cx(s.root, className)}
    >
      <Dropdown
        label={label + " hours"}
        variant={variant}
        size={size}
        disabled={disabled}
        value={String(twelve ? hour % 12 : hour)}
        options={hours}
        onValueChange={(next) =>
          change(Number(next) + (twelve && hour >= 12 ? 12 : 0), minute)
        }
      />
      <span className={s.colon} aria-hidden="true">
        :
      </span>
      <Dropdown
        label={label + " minutes"}
        variant={variant}
        size={size}
        disabled={disabled}
        value={String(minute)}
        options={minutes.map((m) => ({ value: String(m), label: pad(m) }))}
        onValueChange={(next) => change(hour, Number(next))}
      />
      {twelve && (
        <Dropdown
          label={label + " period"}
          variant={variant}
          size={size}
          disabled={disabled}
          value={hour >= 12 ? "PM" : "AM"}
          options={[
            { value: "AM", label: "AM" },
            { value: "PM", label: "PM" },
          ]}
          onValueChange={(next) =>
            change((hour % 12) + (next === "PM" ? 12 : 0), minute)
          }
        />
      )}
      <input
        type="hidden"
        ref={input}
        name={name}
        form={form}
        value={value}
        disabled={disabled}
      />
    </div>
  );
}
