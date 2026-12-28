// The upstream Studio module is served unchanged alongside its own WASM binary.
const profiles = {
  smooth: { precision: 0.35, speckleFloor: 6 },
  balanced: { precision: 0.1, speckleFloor: 2 },
  precise: { precision: 0.03, speckleFloor: 0.5 },
};

export async function traceInkvec(pixels, settings, onProgress) {
  const api = await import(/* @vite-ignore */ settings.moduleUrl);
  await api.default();
  const { width, height } = pixels;
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d").putImageData(pixels, 0, 0);
  const png = await canvas.convertToBlob({ type: "image/png" });
  const studio = new api.Studio();
  try {
    studio.open_bytes(new Uint8Array(await png.arrayBuffer()), "artwork.png");
    const request = {
      tier: "final",
      settings: {
        ...profiles[settings.detail],
        maxColours: settings.colors,
        traceSize: Math.min(2048, Math.max(width, height)),
        traceTransparency: true,
        cleanUpDamage: "off",
        mode: "quality",
      },
    };
    let lastStage = "";
    const result = JSON.parse(
      studio.trace(
        JSON.stringify(request),
        512,
        0,
        1,
        (json) => {
          const { stage } = JSON.parse(json);
          if (typeof stage === "string" && stage !== lastStage) {
            lastStage = stage;
            onProgress(stage);
          }
        },
        () => true,
      ),
    );
    // Studio returns this state without an SVG for a single flat ink,
    // including a fully erased canvas. Keep those editable and exportable.
    if (result.state === "flat") {
      const [r, g, b, alpha] = pixels.data;
      const fill =
        "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
      const rect = alpha
        ? `<rect width="${width}" height="${height}" fill="${fill}" fill-opacity="${alpha / 255}"/>`
        : "";
      return {
        sourceSvg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rect}</svg>`,
        width,
        height,
        inks: Number(alpha > 0),
        shapesCount: Number(alpha > 0),
      };
    }
    if (result.state !== "traced" || !result.svg)
      throw new Error(result.message || "The tracing engine could not trace this image.");
    return {
      sourceSvg: result.svg,
      width,
      height,
      inks: result.report.colours,
      shapesCount: result.report.paths,
    };
  } finally {
    studio.free();
  }
}

// Keep untouched pixels and their edge coverage. Undo restores the original
// pixels automatically when a label and its ink match the baseline again.
export function applyRepairs(pixels, map) {
  const changedInk = map.palette.map((ink, label) =>
    ink.some((value, channel) => value !== map.originalPalette[label][channel]),
  );
  for (let i = 0; i < map.labels.length; i++) {
    const label = map.labels[i];
    if (label !== map.originalLabels[i] || changedInk[label]) {
      pixels.data.set(map.palette[label], 4 * i);
    }
  }
}
