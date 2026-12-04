"use client";
import { useRef, type ReactNode } from "react";
import { Popover } from "../components/popover/Popover";
import { Chevron } from "./Chevron";
import { cx } from "./classes";
import { useControllableState } from "./useControllableState";
import { useFormReset } from "./useFormReset";
import { useMergedRef } from "./useMergedRef";
import type { ControlSize, FieldVariant, OpenState, RootProps } from "./types";
import s from "./PickerField.module.css";
export interface PickerFieldProps
  extends RootProps<"div", "onChange">,
    OpenState {
  label: string;
  name?: string;
  form?: string;
  size?: ControlSize;
  variant?: FieldVariant;
  disabled?: boolean;
}
interface Props extends PickerFieldProps {
  panelWidth?: number;
  display: string;
  serialized: string;
  reset: () => void;
  children: (close: () => void) => ReactNode;
}
function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4m10-4v4M3 10h18" />
    </svg>
  );
}
export function PickerField({
  label,
  name,
  form,
  size = "md",
  variant = "default",
  disabled,
  display,
  panelWidth,
  serialized,
  reset,
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  className,
  ref,
  ...native
}: Props) {
  const [shown, setShown] = useControllableState(
    open,
    defaultOpen,
    onOpenChange,
  );
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const merged = useMergedRef(root, ref);
  useFormReset(field, reset, form);
  function close() {
    root.current?.querySelector<HTMLButtonElement>("button")?.focus();
    setShown(false);
  }
  return (
    <div {...native} className={cx(s.root, className)} ref={merged}>
      <Popover
        label={label}
        panelWidth={panelWidth}
        open={shown}
        onOpenChange={setShown}
        disabled={disabled}
        triggerContent={
          <>
            <span className={s.icon}>
              <CalendarIcon />
            </span>
            <span className={s.label}>{display}</span>
            <Chevron className={s.chevron} />
          </>
        }
        triggerProps={{
          size,
          className: cx(s.trigger, s[variant]),
          "aria-label": label + ": " + display,
        }}
      >
        {children(close)}
      </Popover>
      <input
        type="hidden"
        ref={field}
        name={name}
        form={form}
        value={serialized}
        disabled={disabled}
      />
    </div>
  );
}
