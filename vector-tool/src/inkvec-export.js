// Keep Inkvec's editable primitives and gradients in the SVG. Other formats
// consume exactly this drawing, including its half-pixel viewBox origin.
export async function exportInkvec(vector, format) {
  if (format === "SVG") return vector.sourceSvg;
  const root = new DOMParser().parseFromString(
    vector.sourceSvg,
    "image/svg+xml",
  ).documentElement;
  if (format === "EPS")
    return (await import("./inkvec-eps.js")).toPostScript(root);
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([
    import("jspdf"),
    import("svg2pdf.js"),
  ]);
  const { width, height } = vector;
  const doc = new jsPDF({
    unit: "pt",
    format: [width, height],
    orientation: width > height ? "landscape" : "portrait",
    compress: true,
    putOnlyUsedFonts: true,
  });
  await svg2pdf(root, doc, { x: 0, y: 0, width, height });
  return doc.output("arraybuffer");
}
