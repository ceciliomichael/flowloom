import type { ReactNode } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import s from "./FormField.module.css";
export interface FormFieldProps extends RootProps<"div"> {
  label: string;
  htmlFor: string;
  description?: string;
  error?: string;
  children: ReactNode;
  required?: boolean;
  orientation?: "horizontal" | "vertical";
}
export function FormField({
  label,
  htmlFor,
  description,
  error,
  children,
  required,
  orientation = "vertical",
  className,
  ...props
}: FormFieldProps) {
  return (
    <div
      {...props}
      className={cx(s.field, className)}
      data-orientation={orientation}
    >
      <label htmlFor={htmlFor}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {orientation === "horizontal" ? (
        <div className={s.control}>{children}</div>
      ) : (
        children
      )}
      {description && (
        <small id={htmlFor + "-description"}>{description}</small>
      )}
      {error && (
        <small id={htmlFor + "-error"} className={s.error}>
          {error}
        </small>
      )}
    </div>
  );
}
