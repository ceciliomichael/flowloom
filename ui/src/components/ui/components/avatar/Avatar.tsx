"use client";
import { useState } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps, ControlSize } from "../../utilities/types";
import s from "./Avatar.module.css";
export interface AvatarProps extends RootProps<"span"> {
  name: string;
  src?: string;
  size?: ControlSize;
  shape?: "circle" | "rounded" | "square";
}
export function Avatar({
  name,
  src,
  size = "md",
  shape = "circle",
  className,
  ...props
}: AvatarProps) {
  const [failed, setFailed] = useState<string>();
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0]?.toUpperCase())
      .join("") || "?";
  return (
    <span
      {...props}
      role="img"
      aria-label={props["aria-label"] ?? name}
      className={cx(s.avatar, s[size], className)}
      data-shape={shape}
    >
      {src && failed !== src ? (
        <img src={src} alt="" onError={() => setFailed(src)} />
      ) : (
        <span className={s.initials}>{initials}</span>
      )}
    </span>
  );
}
