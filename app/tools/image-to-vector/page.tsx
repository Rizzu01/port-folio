import type { Metadata } from "next";
import Script from "next/script";
import { ArrowLeft, Upload, SlidersHorizontal } from "lucide-react";

export const metadata: Metadata = { title: "Image to Vector", description: "Convert raster images into editable SVG, PDF and EPS artwork in your browser.", alternates: { canonical: "/tools/image-to-vector" } };

export default function ImageToVectorPage() {
  return <section className="cr-tools-content cr-vector-workspace">
    <a href="/tools" className="cr-tools-back"><ArrowLeft size={15}/> All tools</a>
    <div className="cr-vector-intro"><div className="cr-tools-heading"><h1>Image to <em>vector.</em></h1><p>Trace images, refine shapes and export editable artwork.</p></div>
      <button id="upload" type="button" className="cr-vector-primary"><Upload size={16}/> Open image</button>
      <input hidden id="file" type="file" accept="image/png,image/jpeg,image/gif,image/bmp,image/webp"/>
    </div>
    <div className="cr-vector-grid">
      <section className="cr-vector-editor" aria-label="Artwork preview">
        <div className="cr-vector-toolbar"><div className="cr-vector-tabs" aria-label="Preview mode"><button type="button" data-mode="original">Original</button><button type="button" data-mode="vector" aria-pressed="true">Vector</button><button type="button" data-mode="compare">Compare</button><button type="button" data-mode="repair">Repair</button></div><select id="zoom" aria-label="Preview zoom"><option value="1">Fit</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></div>
        <div className="cr-vector-viewport" id="viewport"><div id="stage"><canvas id="original" aria-label="Original bitmap"/><div id="output" aria-label="Vector artwork"/><canvas id="regions" aria-label="Paint editable color regions"/></div></div>
        <div className="cr-vector-extras" id="compareTools" hidden><label htmlFor="split">Comparison split</label><input type="range" id="split" min="0" max="100" defaultValue="50"/></div>
        <div className="cr-vector-extras" id="repairTools" hidden><label>Brush <select id="brush" defaultValue="3"><option>1</option><option>3</option><option>7</option><option>15</option></select></label><label><input type="checkbox" id="flood"/> Fill connected area</label><button type="button" id="undo" disabled>Undo</button></div>
        <div className="cr-vector-footer"><span id="filename"/><span id="dimensions"/></div>
      </section>
      <aside className="cr-vector-settings"><h2><SlidersHorizontal size={18}/> Trace settings</h2>
        <label htmlFor="engine">Tracing engine</label><select id="engine" defaultValue="inkvec"><option value="inkvec">Precision</option><option value="classic">Classic</option></select>
        <label htmlFor="detail">Curve detail</label><select id="detail" defaultValue="balanced"><option value="smooth">Smooth</option><option value="balanced">Balanced</option><option value="precise">Precise</option></select>
        <div className="cr-vector-range"><label htmlFor="colors">Maximum colors</label><output id="count">16</output></div><input id="colors" type="range" min="2" max="24" defaultValue="16"/>
        <div className="cr-vector-divider"/><label id="paletteLabel">Trace palette</label><div id="palette" role="group" aria-labelledby="paletteLabel"/><label id="inkLabel" hidden>Selected color <input id="ink" type="color"/></label><p className="cr-vector-hint" id="paletteHint">Select a swatch to change its color.</p>
        <div className="cr-vector-divider"/><label htmlFor="format">Export format</label><select id="format" defaultValue="SVG"><option>SVG</option><option>PDF</option><option>EPS</option></select><button id="download" type="button" className="cr-vector-primary" disabled>Download SVG ↓</button><p id="status" role="status">Preparing artwork…</p>
      </aside>
    </div>
    <p className="cr-vector-hint">Drop an image here or paste from your clipboard. Images are processed on this device.</p>
    <Script id="vector-workspace-runtime" src="/vector-runtime/workspace.js" type="module" strategy="afterInteractive"/>
  </section>;
}
