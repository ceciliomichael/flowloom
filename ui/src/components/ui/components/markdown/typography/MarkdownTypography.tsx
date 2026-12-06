"use client";
import { useState, type ReactNode } from "react";
import { cx } from "../../../utilities/classes";
import type { ElementProps } from "../../../utilities/types";
import { Separator } from "../../separator/Separator";
import { IconButton } from "../../button/Button";
import { safeMarkdownUrl } from "../parser/security";
import s from "./MarkdownTypography.module.css";
export interface MarkdownHeadingProps extends ElementProps<"h2"> {
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  anchor?: boolean;
}
export function MarkdownHeading({
  level = 2,
  anchor = true,
  children,
  id,
  className,
  ...props
}: MarkdownHeadingProps) {
  const Tag = ("h" + level) as "h2";
  return (
    <Tag
      {...props}
      id={id}
      className={cx(s.heading, className)}
      data-level={level}
    >
      <span className={s.headingText}>{children}</span>
      {anchor && id && <HeadingAnchor target={id} />}
    </Tag>
  );
}
export interface HeadingAnchorProps
  extends ElementProps<"button", "children" | "type"> {
  target: string;
}
export function HeadingAnchor({
  target,
  className,
  onClick,
  ...props
}: HeadingAnchorProps) {
  const [status, setStatus] = useState("Copy section link");
  return (
    <IconButton
      {...props}
      label={status}
      title={status}
      size="sm"
      variant="ghost"
      className={cx(s.anchor, className)}
      onClick={async (event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        const url = new URL(window.location.href);
        url.hash = target;
        try {
          await navigator.clipboard.writeText(url.href);
          setStatus("Link copied");
        } catch {
          setStatus("Copy unavailable");
        }
      }}
    >
      <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden="true"
      >
        <path
          d="M6 10l4-4M5 11l-1 1a2.8 2.8 0 0 1-4-4l4-4a2.8 2.8 0 0 1 4 0M11 5l1-1a2.8 2.8 0 0 1 4 4l-4 4a2.8 2.8 0 0 1-4 0"
          transform="translate(1 1) scale(.85)"
        />
      </svg>
    </IconButton>
  );
}
export type MarkdownParagraphProps = ElementProps<"p">;
export function MarkdownParagraph({
  className,
  ...props
}: MarkdownParagraphProps) {
  return <p {...props} className={cx(s.paragraph, className)} />;
}
export type InlineCodeProps = ElementProps<"code">;
export function InlineCode({ className, ...props }: InlineCodeProps) {
  return <code {...props} className={cx(s.inlineCode, className)} />;
}
export type MarkdownLinkProps = ElementProps<"a">;
export function MarkdownLink({
  href,
  className,
  children,
  target,
  rel,
  ...props
}: MarkdownLinkProps) {
  const url = safeMarkdownUrl(href);
  return url ? (
    <a
      {...props}
      href={url}
      target={target}
      rel={target === "_blank" ? "noopener noreferrer" : rel}
      className={cx(s.link, className)}
    >
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );
}
export type MarkdownRuleProps = React.ComponentProps<typeof Separator>;
export function MarkdownRule(props: MarkdownRuleProps) {
  return <Separator {...props} />;
}
export interface MarkdownInlineProps extends ElementProps<"span"> {
  kind: "strong" | "em" | "del" | "u" | "mark" | "sup" | "sub" | "abbr" | "kbd";
  children?: ReactNode;
}
export function MarkdownInline({
  kind,
  className,
  ...props
}: MarkdownInlineProps) {
  const Tag = kind as "span";
  return (
    <Tag {...props} className={cx(s.inline, className)} data-kind={kind} />
  );
}
