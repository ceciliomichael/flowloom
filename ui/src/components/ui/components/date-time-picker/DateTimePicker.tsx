"use client";
import { Calendar, type CalendarOptions } from "../calendar/Calendar";
import { formatDate, dateKey, parseDate } from "../calendar/calendarDates";
import { TimePicker } from "../time-picker/TimePicker";
import { Button } from "../button/Button";
import {
  PickerField,
  type PickerFieldProps,
} from "../../utilities/PickerField";
import { useControllableState } from "../../utilities/useControllableState";
import type { FieldVariant, ValueState } from "../../utilities/types";
import { useState } from "react";
import s from "./DateTimePicker.module.css";
export interface DateTimePickerProps
  extends PickerFieldProps,
    CalendarOptions,
    ValueState<string | null> {
  placeholder?: string;
  format?: "12h" | "24h";
  minuteStep?: number;
}
export function DateTimePicker({
  value: controlled,
  defaultValue = null,
  onValueChange,
  placeholder = "Select date and time",
  locale,
  weekStartsOn,
  navigation,
  min,
  max,
  disabledDates,
  disabled,
  format = "12h",
  minuteStep,
  variant = "default",
  ...props
}: DateTimePickerProps) {
  const [value, setValue, reset] = useControllableState(
    controlled,
    defaultValue,
    onValueChange,
  );
  let display = placeholder;
  if (value) {
    const date = parseDate(value.slice(0, 10));
    const [h, m] = value.slice(11, 16).split(":").map(Number);
    date.setHours(h, m);
    display =
      formatDate(value.slice(0, 10), locale) +
      " " +
      new Intl.DateTimeFormat(locale, {
        hour: "numeric",
        minute: "2-digit",
        hour12: format === "12h",
      }).format(date);
  }
  return (
    <PickerField
      {...props}
      variant={variant}
      disabled={disabled}
      display={display}
      serialized={value ?? ""}
      reset={reset}
    >
      {(close) => (
        <DateTimeContent
          initial={value}
          locale={locale}
          weekStartsOn={weekStartsOn}
          navigation={navigation}
          min={min}
          max={max}
          disabledDates={disabledDates}
          format={format}
          minuteStep={minuteStep}
          variant={variant}
          cancel={close}
          apply={(next) => {
            setValue(next);
            close();
          }}
        />
      )}
    </PickerField>
  );
}
function DateTimeContent({
  initial,
  locale,
  weekStartsOn,
  navigation,
  min,
  max,
  disabledDates,
  format,
  minuteStep,
  variant,
  cancel,
  apply,
}: CalendarOptions & {
  initial: string | null;
  format: "12h" | "24h";
  minuteStep?: number;
  variant: FieldVariant;
  cancel: () => void;
  apply: (value: string) => void;
}) {
  const today = dateKey(new Date());
  const [date, setDate] = useState(
    initial?.slice(0, 10) ??
      (min && today < min ? min : max && today > max ? max : today),
  );
  const [time, setTime] = useState(initial?.slice(11, 16) ?? "09:00");
  const allowed = !(
    (min && date < min) ||
    (max && date > max) ||
    disabledDates?.(date)
  );
  return (
    <div className={s.content}>
      <Calendar
        value={date}
        onValueChange={(next) => {
          if (next) setDate(next);
        }}
        locale={locale}
        weekStartsOn={weekStartsOn}
        navigation={navigation}
        min={min}
        max={max}
        disabledDates={disabledDates}
      />
      <div className={s.time}>
        <span>Time</span>
        <TimePicker
          label="Time"
          value={time}
          onValueChange={setTime}
          format={format}
          minuteStep={minuteStep}
          size="sm"
          variant={variant}
        />
      </div>
      <div className={s.actions}>
        <Button size="sm" onClick={cancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!allowed}
          onClick={() => apply(date + "T" + time)}
        >
          Apply
        </Button>
      </div>
    </div>
  );
}
