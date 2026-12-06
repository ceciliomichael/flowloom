// Serialize our own SVG tree with computed presentation properties, not user HTML.
const presentation = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-opacity",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
  "rx",
  "ry",
  "filter",
];
export function exportDiagramSvg(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const original = [svg, ...svg.querySelectorAll<SVGElement>("*")];
  const copied = [clone, ...clone.querySelectorAll<SVGElement>("*")];
  for (let i = 0; i < original.length; i++) {
    const style = getComputedStyle(original[i]);
    for (const property of presentation) {
      const value = style.getPropertyValue(property);
      if (value && !/url\s*\(/i.test(value))
        copied[i].style.setProperty(property, value);
    }
    copied[i].removeAttribute("class");
  }
  // Export at natural SVG dimensions instead of the current viewer zoom.
  clone.removeAttribute("style");
  const box = svg.viewBox.baseVal;
  clone.setAttribute("width", String(box.width));
  clone.setAttribute("height", String(box.height));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.style.fontFamily = getComputedStyle(svg).fontFamily;
  return new XMLSerializer().serializeToString(clone);
}
export function downloadDiagramSvg(svg: SVGSVGElement, title: string) {
  const blob = new Blob([exportDiagramSvg(svg)], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download =
    (title.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "diagram") +
    ".svg";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
