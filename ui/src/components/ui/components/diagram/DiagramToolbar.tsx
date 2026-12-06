import { IconButton, Button } from "../button/Button";
import { Tooltip } from "../tooltip/Tooltip";
import type { ElementProps } from "../../utilities/types";
import s from "./Diagram.module.css";
export interface DiagramToolbarProps extends ElementProps<"div", "children"> {
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onFit: () => void;
  onReset?: () => void;
  onExport: () => void;
  onExpand?: () => void;
  onSource?: () => void;
  showingSource?: boolean;
  disabled?: boolean;
}
export function DiagramToolbar({
  zoom,
  onZoomChange,
  onFit,
  onReset,
  onExport,
  onExpand,
  onSource,
  showingSource,
  disabled,
  ...props
}: DiagramToolbarProps) {
  return (
    <div
      {...props}
      className={[s.toolbar, props.className].filter(Boolean).join(" ")}
    >
      {onSource && (
        <Button variant="ghost" size="sm" onClick={onSource}>
          {showingSource ? "Diagram" : "Source"}
        </Button>
      )}
      <Tooltip content="Zoom out">
        <IconButton
          label="Zoom out"
          size="sm"
          variant="ghost"
          disabled={disabled || zoom <= 0.25}
          onClick={() => onZoomChange(Math.max(0.25, zoom - 0.25))}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M3 8h10" />
          </svg>
        </IconButton>
      </Tooltip>
      <span className={s.zoomValue} aria-live="polite">
        {Math.round(zoom * 100)}%
      </span>
      <Tooltip content="Zoom in">
        <IconButton
          label="Zoom in"
          size="sm"
          variant="ghost"
          disabled={disabled || zoom >= 3}
          onClick={() => onZoomChange(Math.min(3, zoom + 0.25))}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M3 8h10M8 3v10" />
          </svg>
        </IconButton>
      </Tooltip>
      <Tooltip content="Fit to view">
        <IconButton
          label="Fit to view"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={onFit}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4" />
            <rect x="5" y="5" width="6" height="6" rx="1" />
          </svg>
        </IconButton>
      </Tooltip>
      {onReset && (
        <Tooltip content="Reset zoom">
          <IconButton
            label="Reset zoom"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={onReset}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 3v4h4M3.4 6.6a5.5 5.5 0 1 1 0 3.8" />
            </svg>
          </IconButton>
        </Tooltip>
      )}
      <Tooltip content="Download SVG">
        <IconButton
          label="Download SVG"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={onExport}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M8 2v8M4 7l4 4 4-4M2 11v3h12v-3" />
          </svg>
        </IconButton>
      </Tooltip>
      {onExpand && (
        <Tooltip content="Expand diagram">
          <IconButton
            label="Expand diagram"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={onExpand}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4M2 2l4 4m8-4-4 4M2 14l4-4m8 4-4-4" />
            </svg>
          </IconButton>
        </Tooltip>
      )}
    </div>
  );
}
