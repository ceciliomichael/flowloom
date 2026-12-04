"use client";
import {
  Calendar,
  type CalendarOptions,
  type DateRange,
} from "../calendar/Calendar";
import { formatDate, addDays, validDate } from "../calendar/calendarDates";
import { Button } from "../button/Button";
import {
  PickerField,
  type PickerFieldProps,
} from "../../utilities/PickerField";
import { useControllableState } from "../../utilities/useControllableState";
import type { ValueState } from "../../utilities/types";
import s from "./DateRangePicker.module.css";
export interface DateRangePreset {
  label: string;
  value: DateRange;
}
export interface DateRangePickerProps
  extends PickerFieldProps,
    CalendarOptions,
    ValueState<DateRange> {
  placeholder?: string;
  presets?: DateRangePreset[];
  numberOfMonths?: 1 | 2;
}
export function DateRangePicker({
  value: controlled,
  defaultValue = { start: null, end: null },
  onValueChange,
  placeholder = "Select date range",
  presets = [],
  numberOfMonths = 1,
  navigation,
  locale,
  weekStartsOn,
  min,
  max,
  disabledDates,
  disabled,
  ...props
}: DateRangePickerProps) {
  const [value, setValue, reset] = useControllableState(
    controlled,
    defaultValue,
    onValueChange,
  );
  const display = value.start
    ? formatDate(value.start, locale) +
      (value.end ? " – " + formatDate(value.end, locale) : " – …")
    : placeholder;
  function allowed(range: DateRange) {
    if (
      !range.start ||
      !range.end ||
      !validDate(range.start) ||
      !validDate(range.end) ||
      range.start > range.end ||
      (min && range.start < min) ||
      (max && range.end > max)
    )
      return false;
    if (disabledDates)
      for (let day = range.start; day <= range.end; day = addDays(day, 1))
        if (disabledDates(day)) return false;
    return true;
  }
  return (
    <PickerField
      {...props}
      panelWidth={numberOfMonths === 2 ? 484 : undefined}
      disabled={disabled}
      display={display}
      serialized={value.start && value.end ? JSON.stringify(value) : ""}
      reset={reset}
    >
      {(close) => (
        <div className={s.content}>
          <Calendar
            mode="range"
            numberOfMonths={numberOfMonths}
            navigation={navigation}
            value={value}
            locale={locale}
            weekStartsOn={weekStartsOn}
            min={min}
            max={max}
            disabledDates={disabledDates}
            onValueChange={(next) => {
              setValue(next);
              if (next.end) close();
            }}
          />
          {presets.length > 0 && (
            <div className={s.presets}>
              {presets.map((preset) => (
                <Button
                  key={preset.label}
                  size="sm"
                  variant="ghost"
                  disabled={!allowed(preset.value)}
                  onClick={() => {
                    setValue(preset.value);
                    close();
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </PickerField>
  );
}
