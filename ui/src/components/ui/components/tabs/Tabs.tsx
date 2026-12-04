"use client";
import { useId, useRef, type ReactNode, type KeyboardEvent } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps, ValueState } from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import s from "./Tabs.module.css";
export interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}
export interface TabsProps
  extends RootProps<"div", "onChange">,
    ValueState<string> {
  label: string;
  items: TabItem[];
}
export function Tabs({
  label,
  value: controlled,
  defaultValue,
  items,
  onValueChange,
  className,
  ...props
}: TabsProps) {
  const [value, setValue] = useControllableState(
    controlled,
    defaultValue ?? items.find((item) => !item.disabled)?.value ?? "",
    onValueChange,
  );
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = items.findIndex(
    (item) => item.value === value && !item.disabled,
  );
  const current =
    selected >= 0 ? selected : items.findIndex((item) => !item.disabled);
  function key(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" || e.key === "End" ? -1 : 1;
    let next = e.key === "Home" ? -1 : e.key === "End" ? items.length : index;
    for (let i = 0; i < items.length; i++) {
      next = (next + step + items.length) % items.length;
      if (!items[next].disabled) {
        setValue(items[next].value);
        refs.current[next]?.focus();
        break;
      }
    }
  }
  return (
    <div {...props} className={cx(s.root, className)}>
      <div
        role="tablist"
        aria-label={props["aria-label"] ?? label}
        className={s.list}
      >
        {items.map((item, i) => (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={id + "-tab-" + i}
            aria-controls={id + "-panel-" + i}
            aria-selected={i === current}
            tabIndex={i === current ? 0 : -1}
            disabled={item.disabled}
            onClick={() => setValue(item.value)}
            onKeyDown={(e) => key(e, i)}
          >
            <span className={s.label}>{item.label}</span>
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <div
          key={item.value}
          role="tabpanel"
          id={id + "-panel-" + i}
          aria-labelledby={id + "-tab-" + i}
          hidden={i !== current}
          tabIndex={0}
          className={s.panel}
        >
          {item.content}
        </div>
      ))}
    </div>
  );
}
