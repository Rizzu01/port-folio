import { segment, trace } from "./engine.js";
import { traceInkvec, applyRepairs } from "./inkvec.js";

self.onmessage = async ({ data }) => {
  try {
    const map = data.map || segment(data.pixels, data.colors);
    if (!data.map) {
      map.originalLabels = map.crossings?.source || map.labels.slice();
      map.originalPalette = map.palette.map((ink) => [...ink]);
    }
    let vector;
    if (data.engine === "inkvec") {
      if (data.map) applyRepairs(data.pixels, map);
      vector = await traceInkvec(data.pixels, data, (progress) =>
        self.postMessage({ progress }),
      );
    } else {
      vector = trace(map, data.detail);
    }
    const buffers = new Set([map.labels.buffer, map.originalLabels.buffer]);
    for (const field of Object.values(map.crossings || {}))
      buffers.add(field.buffer);
    self.postMessage({ map, vector }, [...buffers]);
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  }
};
