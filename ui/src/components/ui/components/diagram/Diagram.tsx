"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Card } from "../card/Card";
import { Dialog } from "../dialog/Dialog";
import { Alert } from "../alert/Alert";
import { Button } from "../button/Button";
import { cx } from "../../utilities/classes";
import { useMergedRef } from "../../utilities/useMergedRef";
import type { ElementProps } from "../../utilities/types";
import { parseDiagram } from "./parser/parseDiagram";
import { validateData } from "./parser/validation";
import { createTextMetrics } from "./layout/textMetrics";
import { layoutGraph } from "./layout/graphLayout";
import { layoutSequence } from "./layout/sequenceLayout";
import { DiagramCanvas, diagramDimensions } from "./DiagramCanvas";
import { DiagramToolbar } from "./DiagramToolbar";
import { downloadDiagramSvg } from "./utilities/exportSvg";
import type { DiagramData, DiagramLayout, DiagramTextMetrics } from "./types";
import s from "./Diagram.module.css";

export type DiagramProps = Omit<ElementProps<"div">, "children"> & {
  title?: string;
  showSource?: boolean;
} & ({ source: string; data?: never } | { data: DiagramData; source?: never });
function useMetrics(root: React.RefObject<HTMLDivElement | null>) {
  const [font, setFont] = useState({
    family: "system-ui, sans-serif",
    size: 13,
    version: 0,
    ready: false,
  });
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let active = true;
    function sync(force = false) {
      if (!active || !element) return;
      const style = getComputedStyle(element);
      const family = style.fontFamily;
      const size =
        Number.parseFloat(style.getPropertyValue("--ss-font-size-control")) ||
        13;
      setFont((previous) =>
        previous.ready &&
        previous.family === family &&
        previous.size === size &&
        !force
          ? previous
          : {
              family,
              size,
              version: previous.version + (force ? 1 : 0),
              ready: true,
            },
      );
    }
    sync();
    const observer = new MutationObserver(() => sync());
    for (
      let node: HTMLElement | null = element;
      node;
      node = node.parentElement
    )
      observer.observe(node, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme"],
      });
    const loaded = () => sync(true);
    document.fonts?.ready.then(loaded);
    document.fonts?.addEventListener("loadingdone", loaded);
    return () => {
      active = false;
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", loaded);
    };
  }, [root]);
  return useMemo(
    () => createTextMetrics(font.family, font.size, font.ready),
    [font],
  );
}
type ZoomMode = "auto" | "fit" | number;
function DiagramViewport({
  data,
  layout,
  metrics,
  title,
  zoom,
  onResolvedZoom,
  resetKey,
  svgRef,
}: {
  data: DiagramData;
  layout?: DiagramLayout;
  metrics: DiagramTextMetrics;
  title: string;
  zoom: ZoomMode;
  onResolvedZoom: (zoom: number) => void;
  resetKey: number;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, maxHeight: 0 });
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const sync = () => {
      const width = element.clientWidth;
      const maxHeight = parseFloat(getComputedStyle(element).maxHeight) || 0;
      setViewportSize((previous) =>
        previous.width === width && previous.maxHeight === maxHeight
          ? previous
          : { width, maxHeight },
      );
    };
    sync();
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(sync);
    observer?.observe(element);
    window.addEventListener("resize", sync);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, []);
  useEffect(() => {
    if (viewport.current) {
      viewport.current.scrollLeft = 0;
      viewport.current.scrollTop = 0;
    }
  }, [resetKey]);
  const size = diagramDimensions(data, layout, metrics);
  const widthRatio = viewportSize.width ? viewportSize.width / size.width : 1;
  const heightRatio = viewportSize.maxHeight
    ? viewportSize.maxHeight / size.height
    : 1;
  let scale: number;
  if (zoom === "fit") scale = Math.min(1, widthRatio, heightRatio);
  else if (zoom === "auto")
    scale = data.kind === "gantt" ? 1 : Math.min(1, Math.max(0.85, widthRatio));
  else scale = zoom;
  useEffect(() => onResolvedZoom(scale), [scale, onResolvedZoom]);
  return (
    <div
      ref={viewport}
      className={s.viewport}
      tabIndex={0}
      aria-label="Diagram canvas; scroll to pan"
      onPointerDown={(event) => {
        if (
          event.button !== 0 ||
          event.pointerType !== "mouse" ||
          !viewport.current
        )
          return;
        const element = viewport.current;
        if (
          element.scrollWidth <= element.clientWidth &&
          element.scrollHeight <= element.clientHeight
        )
          return;
        drag.current = {
          x: event.clientX,
          y: event.clientY,
          left: element.scrollLeft,
          top: element.scrollTop,
        };
        element.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current,
          element = viewport.current;
        if (!start || !element) return;
        element.scrollLeft = start.left + start.x - event.clientX;
        element.scrollTop = start.top + start.y - event.clientY;
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      <DiagramCanvas
        ref={svgRef}
        data={data}
        layout={layout}
        metrics={metrics}
        title={title}
        style={{ width: size.width * scale, height: "auto", maxWidth: "none" }}
      />
    </div>
  );
}
export interface DiagramSourceProps
  extends Omit<ElementProps<"div">, "children"> {
  source: string;
}
export function DiagramSource({
  source,
  className,
  ...props
}: DiagramSourceProps) {
  const [status, setStatus] = useState("Copy source");
  return (
    <div {...props} className={cx(s.source, className)}>
      <div className={s.sourceHeader}>
        <span>Diagram source</span>
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(source);
              setStatus("Copied");
            } catch {
              setStatus("Copy unavailable");
            }
          }}
        >
          {status}
        </Button>
      </div>
      <pre tabIndex={0}>
        <code>{source}</code>
      </pre>
    </div>
  );
}
export function Diagram({
  source,
  data,
  title = "Diagram",
  showSource = true,
  className,
  ref,
  ...props
}: DiagramProps) {
  const root = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRef(root, ref);
  const svg = useRef<SVGSVGElement>(null);
  const expandedSvg = useRef<SVGSVGElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [sourceView, setSourceView] = useState(false);
  const [zoom, setZoom] = useState<ZoomMode>("auto");
  const [resolvedZoom, setResolvedZoom] = useState(1);
  const [resetKey, setResetKey] = useState(0);
  const metrics = useMetrics(root);
  const result = useMemo(() => {
    try {
      const model = data ? validateData(data) : parseDiagram(source ?? "");
      let layout: DiagramLayout | undefined;
      if (model.kind === "sequence") layout = layoutSequence(model, metrics);
      else if (!["gantt", "pie", "xy"].includes(model.kind ?? "flowchart"))
        layout = layoutGraph(model, metrics);
      return { model, layout, error: undefined };
    } catch (error) {
      return {
        model: undefined,
        layout: undefined,
        error: error instanceof Error ? error.message : "Invalid diagram.",
      };
    }
  }, [source, data, metrics]);
  const effectiveTitle = result.model?.title ?? title;
  const sourceText = source ?? JSON.stringify(data, null, 2);
  function exportSvg() {
    const element = expanded ? expandedSvg.current : svg.current;
    if (element) downloadDiagramSvg(element, effectiveTitle);
  }
  function viewer(isExpanded = false) {
    if (!result.model)
      return (
        <Alert title="Unable to render diagram" tone="warning" role="note">
          {result.error}
        </Alert>
      );
    return (
      <DiagramViewport
        data={result.model}
        layout={result.layout}
        metrics={metrics}
        title={effectiveTitle}
        zoom={zoom}
        onResolvedZoom={setResolvedZoom}
        resetKey={resetKey}
        svgRef={isExpanded ? expandedSvg : svg}
      />
    );
  }
  function toolbar(isExpanded = false) {
    return (
      <DiagramToolbar
        zoom={resolvedZoom}
        onZoomChange={setZoom}
        onFit={() => {
          setZoom("fit");
          setResetKey((value) => value + 1);
        }}
        onReset={() => {
          setZoom("auto");
          setResetKey((value) => value + 1);
        }}
        onExport={exportSvg}
        onExpand={
          isExpanded
            ? undefined
            : () => {
                setSourceView(false);
                setExpanded(true);
              }
        }
        onSource={
          !isExpanded && showSource
            ? () => setSourceView((value) => !value)
            : undefined
        }
        showingSource={sourceView}
        disabled={!result.model || sourceView}
      />
    );
  }
  return (
    <Card {...props} ref={mergedRef} className={cx(s.diagram, className)}>
      <div className={s.header}>
        <strong>{effectiveTitle}</strong>
        {toolbar()}
      </div>
      {sourceView ? (
        <DiagramSource source={sourceText} />
      ) : expanded ? (
        <div className={s.placeholder} />
      ) : (
        viewer()
      )}
      <Dialog
        title={effectiveTitle}
        size="xl"
        open={expanded}
        onOpenChange={setExpanded}
      >
        {expanded && (
          <div className={s.expanded}>
            {toolbar(true)}
            {viewer(true)}
          </div>
        )}
      </Dialog>
    </Card>
  );
}
export type DiagramPreviewProps = DiagramProps;
export function DiagramPreview(props: DiagramPreviewProps) {
  return <Diagram {...props} />;
}
export type {
  DiagramData,
  DiagramNodeData,
  DiagramEdgeData,
  DiagramGroupData,
  DiagramLayout,
  DiagramTextMetrics,
  NodeType,
  Direction,
} from "./types";
export { parseDiagram } from "./parser/parseDiagram";
export { layoutGraph } from "./layout/graphLayout";
export { createTextMetrics } from "./layout/textMetrics";
export * from "./DiagramCanvas";
export * from "./DiagramToolbar";
export * from "./nodes/DiagramNode";
export * from "./nodes/FlowchartNodes";
export * from "./nodes/UMLNodes";
export * from "./nodes/DiagramGroup";
export * from "./edges/DiagramEdge";
export * from "./edges/DiagramEdgeLabel";
