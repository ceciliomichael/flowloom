import type { ReactNode } from "react";
import { cx } from "../../utilities/classes";
import type { RootProps } from "../../utilities/types";
import s from "./Table.module.css";
export interface TableProps extends RootProps<"table"> {
  columns: ReactNode[];
  children: ReactNode;
  caption?: string;
  wrapperClassName?: string;
}
export function Table({
  columns,
  children,
  caption,
  wrapperClassName,
  className,
  ...props
}: TableProps) {
  return (
    <div className={cx(s.wrap, wrapperClassName)}>
      <div className={s.scroll}>
        <table {...props} className={cx(s.table, className)}>
          {caption && <caption>{caption}</caption>}
          <thead>
            <tr>
              {columns.map((column, i) => (
                <th scope="col" key={i}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}
