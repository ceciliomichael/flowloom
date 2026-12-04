"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, IconButton } from "../button/Button";
import { Select } from "../select/Select";
import { Chevron } from "../../utilities/Chevron";
import { cx } from "../../utilities/classes";
import type { RootProps, ValueState } from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import {
  addDays,
  addMonths,
  dateKey,
  monthDays,
  monthStart,
  parseDate,
  validDate,
  type CalendarDate,
  type DateRange,
} from "./calendarDates";
import s from "./Calendar.module.css";
export type { CalendarDate, DateRange } from "./calendarDates";
export interface CalendarOptions {
  locale?: string;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  min?: CalendarDate;
  max?: CalendarDate;
  disabledDates?: (date: CalendarDate) => boolean;
  disabled?: boolean;
  navigation?: "buttons" | "dropdown";
}
type Selection =
  | ({ mode?: "single" } & ValueState<CalendarDate | null>)
  | ({ mode: "multiple" } & ValueState<CalendarDate[]>)
  | ({ mode: "range" } & ValueState<DateRange>);
export type CalendarProps = RootProps<"div", "onChange"> &
  CalendarOptions &
  Selection & {
    month?: CalendarDate;
    defaultMonth?: CalendarDate;
    onMonthChange?: (month: CalendarDate) => void;
    numberOfMonths?: number;
  };
export function Calendar({
  mode,
  value,
  defaultValue,
  onValueChange,
  month: controlledMonth,
  defaultMonth,
  onMonthChange,
  numberOfMonths = 1,
  navigation = "buttons",
  locale,
  weekStartsOn = 0,
  min,
  max,
  disabledDates,
  disabled = false,
  className,
  ...native
}: CalendarProps) {
  const [selection, setSelection] = useControllableState<
    CalendarDate | null | CalendarDate[] | DateRange
  >(
    value,
    defaultValue ??
      (mode === "multiple"
        ? []
        : mode === "range"
          ? { start: null, end: null }
          : null),
    onValueChange as
      | ((value: CalendarDate | null | CalendarDate[] | DateRange) => void)
      | undefined,
  );
  const [today] = useState(() => dateKey(new Date()));
  const selected =
    typeof selection === "string"
      ? selection
      : Array.isArray(selection)
        ? selection[0]
        : selection?.start;
  const initial = defaultMonth ?? selected ?? today;
  const bounded =
    min && initial < min ? min : max && initial > max ? max : initial;
  const [month, setMonth] = useControllableState(
    controlledMonth === undefined ? undefined : monthStart(controlledMonth),
    monthStart(bounded),
    onMonthChange,
  );
  const [active, setActive] = useState(bounded);
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const pending = useRef<string | null>(null);
  const count = Math.max(1, Math.min(3, Math.floor(numberOfMonths) || 1));
  const months = Array.from({ length: count }, (_, i) => addMonths(month, i));
  const groups = months.map((displayMonth) => ({
    month: displayMonth,
    days: monthDays(displayMonth, weekStartsOn),
  }));
  const days = groups.flatMap((group) =>
    count === 1
      ? group.days
      : group.days.filter((day) => monthStart(day) === group.month),
  );
  const monthFormat = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  });
  const title = monthFormat.format(parseDate(month));
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const weekdayLong = new Intl.DateTimeFormat(locale, { weekday: "long" });
  const unavailable = (day: CalendarDate) =>
    disabled ||
    !validDate(day) ||
    !!(min && day < min) ||
    !!(max && day > max) ||
    !!disabledDates?.(day);
  function isSelected(day: CalendarDate) {
    if (Array.isArray(selection)) return selection.includes(day);
    if (selection && typeof selection === "object")
      return day === selection.start || day === selection.end;
    return selection === day;
  }
  function inRange(day: CalendarDate) {
    return (
      mode === "range" &&
      selection &&
      typeof selection === "object" &&
      !Array.isArray(selection) &&
      selection.start &&
      selection.end &&
      day > selection.start &&
      day < selection.end
    );
  }
  function choose(day: CalendarDate) {
    if (unavailable(day)) return;
    if (mode === "multiple") {
      const previous = Array.isArray(selection) ? selection : [];
      setSelection(
        previous.includes(day)
          ? previous.filter((d) => d !== day)
          : [...previous, day].sort(),
      );
    } else if (mode === "range") {
      const previous =
        selection && typeof selection === "object" && !Array.isArray(selection)
          ? selection
          : { start: null, end: null };
      if (!previous.start || previous.end)
        setSelection({ start: day, end: null });
      else {
        const start = day < previous.start ? day : previous.start;
        const end = day < previous.start ? previous.start : day;
        let blocked = false;
        if (disabledDates)
          for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
            if (unavailable(cursor)) {
              blocked = true;
              break;
            }
          }
        setSelection(blocked ? { start: day, end: null } : { start, end });
      }
    } else setSelection(day);
    setActive(day);
    if (!months.includes(monthStart(day))) {
      pending.current = day;
      setMonth(monthStart(day));
    }
  }
  function moveMonth(next: CalendarDate) {
    setMonth(monthStart(next));
    setActive(next);
  }
  useEffect(() => {
    if (pending.current && cells.current.has(pending.current)) {
      cells.current.get(pending.current)?.focus();
      pending.current = null;
    }
  }, [month, active]);
  const tabDate =
    days.includes(active) && !unavailable(active)
      ? active
      : days.find(
          (day) => months.includes(monthStart(day)) && !unavailable(day),
        );
  function key(event: KeyboardEvent<HTMLButtonElement>, day: CalendarDate) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const offsets: Record<string, number> = {
      ArrowLeft: rtl ? 1 : -1,
      ArrowRight: rtl ? -1 : 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    let next: CalendarDate;
    if (event.key in offsets) next = addDays(day, offsets[event.key]);
    else if (event.key === "Home")
      next = addDays(day, -((parseDate(day).getDay() - weekStartsOn + 7) % 7));
    else if (event.key === "End")
      next = addDays(
        day,
        6 - ((parseDate(day).getDay() - weekStartsOn + 7) % 7),
      );
    else if (event.key === "PageUp" || event.key === "PageDown")
      next = addMonths(
        day,
        (event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1),
      );
    else return;
    event.preventDefault();
    const direction = next < day ? -1 : 1;
    for (let i = 0; i < 366 && unavailable(next); i++) {
      if ((min && next < min) || (max && next > max)) return;
      next = addDays(next, direction);
    }
    if (unavailable(next)) return;
    pending.current = next;
    setActive(next);
    if (!months.includes(monthStart(next))) setMonth(monthStart(next));
    else cells.current.get(next)?.focus();
  }
  const previousMonth = addMonths(month, -1),
    nextMonth = addMonths(month, 1);
  const year = parseDate(month).getFullYear();
  const firstYear = min
    ? parseDate(min).getFullYear()
    : Math.max(1, year - 100);
  const lastYear = max
    ? parseDate(max).getFullYear()
    : Math.min(9999, year + 100);
  const years = Array.from(
    { length: Math.max(0, lastYear - firstYear + 1) },
    (_, i) => ({ value: String(firstYear + i), label: String(firstYear + i) }),
  );
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const key =
      String(year).padStart(4, "0") +
      "-" +
      String(i + 1).padStart(2, "0") +
      "-01";
    return {
      value: key,
      label: new Intl.DateTimeFormat(locale, { month: "short" }).format(
        parseDate(key),
      ),
      disabled: !!(
        (min && key < monthStart(min)) ||
        (max && key > monthStart(max))
      ),
    };
  });
  function changeYear(nextYear: string) {
    const key = nextYear.padStart(4, "0") + month.slice(4);
    moveMonth(
      min && key < monthStart(min)
        ? monthStart(min)
        : max && key > monthStart(max)
          ? monthStart(max)
          : key,
    );
  }
  return (
    <div
      {...native}
      className={cx(s.calendar, className)}
      data-month-count={count}
    >
      <div className={s.header}>
        <IconButton
          label="Previous month"
          size="sm"
          variant="ghost"
          disabled={disabled || !!(min && previousMonth < monthStart(min))}
          onClick={() => moveMonth(previousMonth)}
        >
          <Chevron className={s.previous} />
        </IconButton>
        {navigation === "dropdown" ? (
          <div className={s.navigation}>
            <Select
              label="Month"
              size="sm"
              value={month}
              options={monthOptions}
              disabled={disabled}
              onValueChange={moveMonth}
            />
            <Select
              label="Year"
              size="sm"
              value={String(year)}
              options={years}
              disabled={disabled}
              onValueChange={changeYear}
            />
          </div>
        ) : (
          <span className={s.title} aria-live="polite">
            {title}
          </span>
        )}
        <IconButton
          label="Next month"
          size="sm"
          variant="ghost"
          disabled={disabled || !!(max && nextMonth > monthStart(max))}
          onClick={() => moveMonth(nextMonth)}
        >
          <Chevron className={s.next} />
        </IconButton>
      </div>
      <div className={s.months}>
        {groups.map(({ month: displayMonth, days }) => (
          <div key={displayMonth} className={s.month}>
            {count > 1 && (
              <div className={s.monthTitle}>
                {monthFormat.format(parseDate(displayMonth))}
              </div>
            )}
            <div
              role="grid"
              aria-label={monthFormat.format(parseDate(displayMonth))}
              aria-multiselectable={
                (mode !== undefined && mode !== "single") || undefined
              }
            >
              <div role="row" className={s.week}>
                {days.slice(0, 7).map((day) => (
                  <span
                    key={day}
                    role="columnheader"
                    aria-label={weekdayLong.format(parseDate(day))}
                  >
                    {weekday.format(parseDate(day))}
                  </span>
                ))}
              </div>
              {Array.from({ length: 6 }, (_, row) => (
                <div role="row" className={s.week} key={row}>
                  {days.slice(row * 7, row * 7 + 7).map((day) =>
                    count > 1 && monthStart(day) !== displayMonth ? (
                      <div role="gridcell" key={day} aria-disabled="true" />
                    ) : (
                      <div
                        role="gridcell"
                        key={day}
                        aria-selected={!!(isSelected(day) || inRange(day))}
                        className={s.cell}
                        data-range={!!inRange(day)}
                      >
                        <Button
                          ref={(el) => {
                            if (el) cells.current.set(day, el);
                            else cells.current.delete(day);
                          }}
                          size="sm"
                          variant={isSelected(day) ? "primary" : "ghost"}
                          className={s.day}
                          data-outside={monthStart(day) !== displayMonth}
                          aria-label={full.format(parseDate(day))}
                          aria-current={day === today ? "date" : undefined}
                          disabled={unavailable(day)}
                          tabIndex={day === tabDate ? 0 : -1}
                          onFocus={() => setActive(day)}
                          onKeyDown={(event) => key(event, day)}
                          onClick={() => choose(day)}
                        >
                          {parseDate(day).getDate()}
                        </Button>
                      </div>
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
