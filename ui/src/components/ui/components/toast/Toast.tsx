"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cx } from "../../utilities/classes";
import type { RootProps, OpenState, Tone } from "../../utilities/types";
import { useControllableState } from "../../utilities/useControllableState";
import { IconButton } from "../button/Button";
import { CloseIcon } from "../../utilities/CloseIcon";
import { getActiveModal, subscribeModal } from "../../utilities/modalLayer";
import { useMergedRef } from "../../utilities/useMergedRef";
import s from "./Toast.module.css";
export interface ToastProps
  extends RootProps<"div", "title" | "onChange">,
    OpenState {
  title: string;
  description?: string;
  dismissLabel?: string;
  duration?: number;
  tone?: Tone;
  variant?: "default" | "soft" | "outline";
  icon?: ReactNode;
}
export function Toast({
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  title,
  description,
  dismissLabel = "Dismiss notification",
  duration = 0,
  tone = "neutral",
  variant = "default",
  icon,
  className,
  ref,
  ...props
}: ToastProps) {
  const [open, setOpen] = useControllableState(
    controlled,
    defaultOpen,
    onOpenChange,
  );
  const close = useRef(setOpen);
  const region = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRef(region, ref);
  const modal = useSyncExternalStore(
    subscribeModal,
    getActiveModal,
    () => null,
  );
  useLayoutEffect(() => {
    const el = region.current;
    if (
      !open ||
      !el ||
      typeof el.showPopover !== "function" ||
      el.closest("dialog")?.open === false
    )
      return;
    el.setAttribute("popover", "manual");
    el.dataset.ssToastLayer = "";
    el.showPopover();
    return () => {
      if (el.matches(":popover-open")) el.hidePopover();
      el.removeAttribute("popover");
      delete el.dataset.ssToastLayer;
    };
  }, [open, modal]);
  useEffect(() => {
    close.current = setOpen;
  }, [setOpen]);
  useEffect(() => {
    if (!open || duration <= 0) return;
    const timer = setTimeout(() => close.current(false), duration);
    return () => clearTimeout(timer);
  }, [open, duration]);
  const notification = (
    <div
      {...props}
      ref={mergedRef}
      className={cx(s.region, className)}
      aria-live={props["aria-live"] ?? "polite"}
      aria-atomic="true"
    >
      {open && (
        <div className={s.toast} data-tone={tone} data-variant={variant}>
          {icon && (
            <span className={s.icon} aria-hidden="true">
              {icon}
            </span>
          )}
          <div>
            <strong>{title}</strong>
            {description && <p>{description}</p>}
          </div>
          <IconButton
            label={dismissLabel}
            size="sm"
            variant="ghost"
            onClick={() => setOpen(false)}
          >
            <CloseIcon />
          </IconButton>
        </div>
      )}
    </div>
  );
  return modal && open ? createPortal(notification, modal) : notification;
}
