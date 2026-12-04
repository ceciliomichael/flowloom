"use client";
import {
  Calendar,
  type CalendarOptions,
  type CalendarDate,
} from "../calendar/Calendar";
import { formatDate } from "../calendar/calendarDates";
import {
  PickerField,
  type PickerFieldProps,
} from "../../utilities/PickerField";
import { useControllableState } from "../../utilities/useControllableState";
import type { ValueState } from "../../utilities/types";
import s from "./DatePicker.module.css";
export interface DatePickerProps
  extends PickerFieldProps,
    CalendarOptions,
    ValueState<CalendarDate | null> {
  placeholder?: string;
}
export function DatePicker({
  value: controlled,
  defaultValue = null,
  onValueChange,
  placeholder = "Select date",
  locale,
  weekStartsOn,
  navigation,
  min,
  max,
  disabledDates,
  disabled,
  ...props
}: DatePickerProps) {
  const [value, setValue, reset] = useControllableState(
    controlled,
    defaultValue,
    onValueChange,
  );
  return (
    <PickerField
      {...props}
      disabled={disabled}
      display={value ? formatDate(value, locale) : placeholder}
      serialized={value ?? ""}
      reset={reset}
    >
      {(close) => (
        <div className={s.content}>
          <Calendar
            value={value}
            locale={locale}
            weekStartsOn={weekStartsOn}
            navigation={navigation}
            min={min}
            max={max}
            disabledDates={disabledDates}
            onValueChange={(next) => {
              setValue(next);
              close();
            }}
          />
        </div>
      )}
    </PickerField>
  );
}
